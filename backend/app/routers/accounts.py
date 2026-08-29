"""Accounts, transactions (activity), transaction details, search (§7–20, §68)."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from ..auth import DbDep, UserDep
from ..models import Account, Transaction
from ..schemas import AccountOut, AccountsOut, TxnListOut, TxnOut

router = APIRouter(tags=["accounts"])


@router.get("/accounts", response_model=AccountsOut)
def accounts(db: DbDep, user: UserDep):
    rows = db.query(Account).filter(Account.user_id == user.id).all()
    order = {"USD": 0, "EUR": 1, "NGN": 2, "GBP": 3}
    rows.sort(key=lambda a: order.get(a.currency, 9))
    return AccountsOut(accounts=[AccountOut(
        id=a.id, currency=a.currency, available=a.available, held=a.held,
        pending=a.pending, status=a.status,
    ) for a in rows])


@router.get("/transactions", response_model=TxnListOut)
def transactions(
    db: DbDep,
    user: UserDep,
    filter: str | None = Query(None, alias="filter"),
    card_id: str | None = None,
    q: str | None = None,
    limit: int = 100,
):
    query = db.query(Transaction).filter(Transaction.user_id == user.id)
    if card_id:
        query = query.filter(Transaction.card_id == card_id)
    if q:
        like = f"%{q}%"
        query = query.filter(
            (Transaction.counterparty.ilike(like)) | (Transaction.reference.ilike(like)) | (Transaction.currency.ilike(like))
        )
    rows = query.order_by(Transaction.created_at.desc()).limit(limit).all()
    if filter and filter != "all":
        mapping = {
            "payments": ["merchant", "receive"],
            "transfers": ["send"],
            "fx": ["convert"],
            "card": ["card", "refund"],
            "deposits": ["deposit"],
            "withdrawals": ["withdraw"],
        }
        types = mapping.get(filter)
        if types:
            rows = [t for t in rows if t.type in types]
    return TxnListOut(transactions=[TxnOut.from_model(t) for t in rows])


@router.get("/transactions/{txn_id}", response_model=TxnOut)
def txn_detail(txn_id: str, db: DbDep, user: UserDep):
    t = db.query(Transaction).filter(Transaction.id == txn_id, Transaction.user_id == user.id).first()
    if t is None:
        raise HTTPException(404, "Transaction not found")
    return TxnOut.from_model(t)
