"""Ops reconciliation report (§88, §98).

Serves the numbers an operator (or a curious customer on the desktop panel)
needs to trust the machine:

- conservation   — every currency's total ledger movement sums to zero
- accounts       — per-account ledger truth vs the cached balance projection
- funnel         — transaction counts by honest status
- stuck          — non-terminal transactions past their reconcile deadline
- fx_book        — net house FX position per currency
- lp             — pool ledger cash vs position liabilities (+ queued exits)
- disputes       — open investigation load
"""
from __future__ import annotations

import time

from fastapi import APIRouter
from sqlalchemy import func

from ..auth import DbDep, UserDep
from ..ledger import Entry, post  # noqa: F401  (post re-exported for tooling)
from ..models import (
    Account,
    Dispute,
    LedgerEntry,
    LPPosition,
    LPPool,
    Transaction,
)
from ..money import format_minor

router = APIRouter(prefix="/ops", tags=["ops"])


@router.get("/reconciliation")
def reconciliation(db: DbDep, user: UserDep):
    now = int(time.time() * 1000)
    TERMINAL = ("completed", "failed", "refunded", "resolved_refund", "resolved_rejected", "withdrawn")

    # -- conservation: sum of all signed entries per currency must be zero
    rows = (
        db.query(LedgerEntry.currency, func.sum(LedgerEntry.amount).label("total"))
        .group_by(LedgerEntry.currency)
        .all()
    )
    conservation = [
        {"currency": ccy, "total": int(total or 0), "balanced": int(total or 0) == 0}
        for ccy, total in rows
    ]

    # -- per-account: ledger truth vs balance projection (available + held)
    account_rows = (
        db.query(LedgerEntry.account, LedgerEntry.currency, func.sum(LedgerEntry.amount).label("net"))
        .group_by(LedgerEntry.account, LedgerEntry.currency)
        .all()
    )
    ledger_net = {(a, c): int(n or 0) for a, c, n in account_rows}
    accounts_out = []
    for a in db.query(Account).all():
        posted = ledger_net.get((f"user:{a.user_id}:{a.currency}", a.currency), 0)
        projected = a.available + a.held  # pending = funding in transit, pre-ledger
        accounts_out.append({
            "user_id": a.user_id[:14] + "…",
            "currency": a.currency,
            "available": a.available,
            "held": a.held,
            "pending": a.pending,
            "ledger_posted": posted,
            "delta": posted - projected,
            "balanced": posted == projected,
            "status": a.status,
        })

    # -- status funnel
    funnel_rows = db.query(Transaction.status, func.count(Transaction.id)).group_by(Transaction.status).all()
    funnel = [{"status": s, "count": int(n)} for s, n in funnel_rows]

    # -- stuck: should have resolved by now but didn't
    stuck = (
        db.query(Transaction)
        .filter(
            Transaction.resolved == False,  # noqa: E712
            Transaction.resolve_at.isnot(None),
            Transaction.resolve_at < now - 5_000,
        )
        .count()
    )

    # -- FX book: what the house is long/short per currency on the fx desk
    fx_rows = (
        db.query(LedgerEntry.currency, func.sum(LedgerEntry.amount).label("net"))
        .filter(LedgerEntry.account == "house:fx")
        .group_by(LedgerEntry.currency)
        .all()
    )
    fx_book = [{"currency": c, "net_position": int(n or 0)} for c, n in fx_rows]

    # -- LP: ledger cash per pool vs position liabilities
    pools_out = []
    for p in db.query(LPPool).all():
        cash_keys = (f"pool:{p.id}", f"pool:lp_{p.currency.lower()}")
        cash = sum(v for (acct_name, _ccy), v in ledger_net.items() if acct_name in cash_keys)
        liab = (
            db.query(
                func.coalesce(func.sum(LPPosition.principal + LPPosition.earned + LPPosition.unrealized), 0)
            )
            .filter(LPPosition.pool_id == p.id)
            .scalar()
        )
        pools_out.append({
            "pool_id": p.id,
            "name": p.name,
            "currency": p.currency,
            "ledger_cash": int(cash),
            "position_liability": int(liab or 0),
            "delta": int(cash) - int(liab or 0),
            "utilization": p.utilization,
        })

    # -- disputes load
    dispute_rows = db.query(Dispute.status, func.count(Dispute.id)).group_by(Dispute.status).all()
    disputes = [{"status": s, "count": int(n)} for s, n in dispute_rows]

    # -- my accounts quick view (formatted)
    mine = []
    for a in db.query(Account).filter(Account.user_id == user.id).all():
        posted = ledger_net.get((f"user:{user.id}:{a.currency}", a.currency), 0)
        projected = a.available + a.held
        mine.append({
            "currency": a.currency,
            "available_label": format_minor(a.available, a.currency),
            "ledger_posted": posted,
            "projected": projected,
            "balanced": posted == projected,
        })

    healthy = all(c["balanced"] for c in conservation) and all(a["balanced"] for a in accounts_out)

    return {
        "generated_at": now,
        "healthy": healthy,
        "conservation": conservation,
        "my_accounts": mine,
        "accounts": accounts_out,
        "funnel": funnel,
        "stuck_past_deadline": stuck,
        "fx_book": fx_book,
        "lp_pools": pools_out,
        "disputes": disputes,
    }
