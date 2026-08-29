"""Double-entry ledger (Master Plan §88.1, §98).

The ledger is the financial source of truth. Account balances are derived
projections; every movement posts balanced entries. post() refuses any
batch that does not sum to zero per currency.
"""
from __future__ import annotations

import uuid
from dataclasses import dataclass

from sqlalchemy.orm import Session

from .models import LedgerEntry


@dataclass
class Entry:
    account: str
    currency: str
    amount: int  # signed minor units


def post(db: Session, txn_id: str, entries: list[Entry]) -> None:
    """Validate and persist a balanced set of entries for one transaction."""
    by_currency: dict[str, int] = {}
    for e in entries:
        by_currency[e.currency] = by_currency.get(e.currency, 0) + e.amount
    unbalanced = {c: v for c, v in by_currency.items() if v != 0}
    if unbalanced:
        raise ValueError(f"Unbalanced ledger batch for {txn_id}: {unbalanced}")

    for e in entries:
        db.add(LedgerEntry(id=f"le_{uuid.uuid4().hex[:12]}", txn_id=txn_id, account=e.account, currency=e.currency, amount=e.amount))


def apply_delta(db: Session, user_id: str, currency: str, available: int = 0, held: int = 0, pending: int = 0) -> None:
    """Project deltas onto the user's account row (cached view of the ledger).

    Uses a single atomic UPDATE (relative to the stored value) so concurrent
    request/sweep writers can never lose an increment.
    """
    from .models import Account

    acct = db.query(Account).filter(Account.user_id == user_id, Account.currency == currency).first()
    if acct is None:
        db.add(Account(id=f"acct_{user_id[:8]}_{currency}", user_id=user_id, currency=currency,
                       available=available, held=held, pending=pending))
        return
    db.query(Account).filter(Account.user_id == user_id, Account.currency == currency).update({
        Account.available: Account.available + available,
        Account.held: Account.held + held,
        Account.pending: Account.pending + pending,
    }, synchronize_session=False)


def debit_available(db: Session, user_id: str, currency: str, amount: int) -> bool:
    """Atomically check-and-debit. False when funds are insufficient.

    One UPDATE ... WHERE available >= amount — the funds check and the debit
    are the same statement, so no interleaving can double-spend (§88.3).
    """
    from .models import Account

    rows = (
        db.query(Account)
        .filter(
            Account.user_id == user_id,
            Account.currency == currency,
            Account.status == "active",
            Account.available >= amount,
        )
        .update({Account.available: Account.available - amount}, synchronize_session=False)
    )
    return rows > 0


def hold_funds(db: Session, user_id: str, currency: str, amount: int) -> bool:
    """Atomically move `amount` from Available to Held (authorization hold)."""
    from .models import Account

    rows = (
        db.query(Account)
        .filter(
            Account.user_id == user_id,
            Account.currency == currency,
            Account.status == "active",
            Account.available >= amount,
        )
        .update({
            Account.available: Account.available - amount,
            Account.held: Account.held + amount,
        }, synchronize_session=False)
    )
    return rows > 0
