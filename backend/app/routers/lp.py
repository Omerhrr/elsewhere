"""Liquidity Provider product (§48–59): pools, positions, deposits, withdrawals.

LP capital is separate from ordinary balances (§88.15). Withdrawals respect
pool free liquidity (§56): immediate when liquidity exists, otherwise queued.
"""
from __future__ import annotations

import time

from fastapi import APIRouter, HTTPException

from ..auth import DbDep, UserDep
from ..ledger import Entry, debit_available, post
from ..models import Account, LPPool, LPPosition, LPTransaction
from ..money import format_minor
from ..notify import notify, trace
from ..schemas import (
    LPDepositIn,
    LPPositionOut,
    LPPositionsOut,
    LPTransactionOut,
    LPTransactionsOut,
    LPWithdrawIn,
    OkOut,
    PoolOut,
    PoolsOut,
)
from ..simulator import rid

router = APIRouter(prefix="/lp", tags=["lp"])


@router.post("/onboarding", response_model=OkOut)
def complete_onboarding(db: DbDep, user: UserDep):
    user.lp_onboarded = True
    notify(db, user.id, "lp", "Liquidity Provider access enabled",
           "You can now choose a pool and provide liquidity. LP capital is separate from your account balances.")
    db.commit()
    return OkOut()


@router.get("/pools", response_model=PoolsOut)
def pools(db: DbDep):
    rows = db.query(LPPool).all()
    return PoolsOut(pools=[PoolOut(
        id=p.id, currency=p.currency, name=p.name, utilization=p.utilization,
        tvl=p.tvl, indicative_yield=p.indicative_yield, status=p.status,
        genesis_share=p.genesis_share,
    ) for p in rows])


@router.get("/positions", response_model=LPPositionsOut)
def positions(db: DbDep, user: UserDep):
    rows = db.query(LPPosition).filter(LPPosition.user_id == user.id).all()
    return LPPositionsOut(positions=[LPPositionOut(
        id=p.id, pool_id=p.pool_id, currency=p.currency, principal=p.principal,
        earned=p.earned, unrealized=p.unrealized, status=p.status, created_at=p.created_at,
    ) for p in rows])


@router.get("/transactions", response_model=LPTransactionsOut)
def lp_transactions(db: DbDep, user: UserDep):
    rows = (
        db.query(LPTransaction)
        .filter(LPTransaction.user_id == user.id)
        .order_by(LPTransaction.created_at.desc())
        .limit(50)
        .all()
    )
    return LPTransactionsOut(transactions=[LPTransactionOut(
        id=t.id, position_id=t.position_id, type=t.type, amount=t.amount,
        status=t.status, created_at=t.created_at, note=t.note,
    ) for t in rows])


@router.post("/positions", response_model=LPPositionOut)
def lp_deposit(body: LPDepositIn, db: DbDep, user: UserDep):
    pool = db.get(LPPool, body.pool_id)
    if pool is None:
        raise HTTPException(404, "Pool not found")
    if pool.status != "open":
        raise HTTPException(409, f"{pool.name} is not accepting new liquidity right now")
    acct = db.query(Account).filter(Account.user_id == user.id, Account.currency == pool.currency).first()
    if acct is None or acct.status != "active":
        raise HTTPException(404, "Funding account unavailable")
    if not debit_available(db, user.id, pool.currency, body.amount):
        raise HTTPException(400, "Insufficient available funds. LP capital funds from your available balance.")

    now = int(time.time() * 1000)
    pos = (
        db.query(LPPosition)
        .filter(LPPosition.user_id == user.id, LPPosition.pool_id == pool.id)
        .first()
    )
    if pos is None:
        pos = LPPosition(id=rid("pos"), user_id=user.id, pool_id=pool.id,
                         currency=pool.currency, principal=0,
                         created_at=now, last_accrual_at=now)
        db.add(pos)
    pos.principal += body.amount
    lpt = LPTransaction(id=rid("lpt"), position_id=pos.id, user_id=user.id,
                        type="deposit", amount=body.amount, status="completed", created_at=now)
    db.add(lpt)
    post(db, lpt.id, [
        Entry(f"user:{user.id}:{pool.currency}", pool.currency, -body.amount),
        Entry(f"pool:{pool.id}", pool.currency, body.amount),
    ])
    trace(db, user.id, "Liquidity",
          f"LP deposit {format_minor(body.amount, pool.currency)} {pool.currency} → {pool.name}", kind="ok")
    trace(db, user.id, "Ledger", "LP position updated (separate from customer balances)")
    notify(db, user.id, "lp", "Liquidity provided",
           f"{format_minor(body.amount, pool.currency)} {pool.currency} committed to {pool.name}.")
    db.commit()
    db.refresh(pos)
    return LPPositionOut(
        id=pos.id, pool_id=pos.pool_id, currency=pos.currency, principal=pos.principal,
        earned=pos.earned, unrealized=pos.unrealized, status=pos.status, created_at=pos.created_at,
    )


@router.post("/withdrawals", response_model=LPTransactionOut)
def lp_withdraw(body: LPWithdrawIn, db: DbDep, user: UserDep):
    pos = db.query(LPPosition).filter(LPPosition.id == body.position_id, LPPosition.user_id == user.id).first()
    if pos is None:
        raise HTTPException(404, "Position not found")
    pool = db.get(LPPool, pos.pool_id)
    if pos.principal + pos.earned + pos.unrealized < body.amount:
        raise HTTPException(400, "Withdrawal exceeds your position value")
    if body.amount > pos.principal:
        raise HTTPException(400, "Withdraw principal first; earnings settle with the position")

    now = int(time.time() * 1000)
    free_liquidity = int(pool.tvl * (1 - pool.utilization))
    immediate = body.amount <= free_liquidity
    lpt = LPTransaction(
        id=rid("lpt"), position_id=pos.id, user_id=user.id,
        type="withdraw_request", amount=body.amount,
        status="pending" if immediate else "queued",
        created_at=now,
        eta=now + 6_000 if immediate else now + 45_000,
        note=None if immediate else "Queued — pool utilization is high. You'll see it here the moment liquidity frees up.",
    )
    db.add(lpt)
    pos.principal -= body.amount
    trace(db, user.id, "Liquidity",
          "Withdrawal approved — free liquidity available" if immediate
          else "Withdrawal queued behind pool utilization",
          kind="ok" if immediate else "warn")
    notify(db, user.id, "lp",
           "Withdrawal executing" if immediate else "Withdrawal requested",
           "Free pool liquidity detected — settling now." if immediate
           else "Pool utilization is high. Your request will execute when liquidity frees up.")
    db.commit()
    db.refresh(lpt)
    return LPTransactionOut(
        id=lpt.id, position_id=lpt.position_id, type=lpt.type, amount=lpt.amount,
        status=lpt.status, created_at=lpt.created_at, note=lpt.note,
    )
