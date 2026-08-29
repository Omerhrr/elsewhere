"""Partner-rail simulator + deadline-based reconciliation scheduler.

Stands in for payment partners / card networks / payout rails. Outcomes
are weighted so the product demonstrates every honest financial state:
completed, pending, UNKNOWN, failed (§9.6, §27, §36–37, §88.5/6).

run_sweep() is invoked every second by the background task started in
main.py. It is fully deadline-driven (transactions carry resolve_at),
so restarting the API reconciles to the same state — nothing is lost.
"""
from __future__ import annotations

import json
import random
import time
import uuid

from sqlalchemy.orm import Session

from .config import settings
from .ledger import Entry, apply_delta, post
from .models import LPTransaction, Notification, SupportCase, Transaction, User
from .money import format_minor
from .notify import notify, trace
from .cards_logic import advance_shipping

HOUR = 3_600_000
DAY = 24 * HOUR


def _outcome(is_first_send: bool) -> tuple[str, int]:
    if is_first_send:
        return "completed", 2600 + random.randint(0, 1200)
    r = random.random()
    if r < 0.62:
        return "completed", 2400 + random.randint(0, 2200)
    if r < 0.78:
        return "pending", 9000 + random.randint(0, 6000)
    if r < 0.88:
        return "unknown", 14000 + random.randint(0, 8000)
    return (
        "failed",
        3200 + random.randint(0, 2000),
    )


def timeline_for(txn_type: str, now: int) -> list[dict]:
    tl: dict[str, list[dict]] = {
        "send": [
            {"label": "Created", "state": "done", "at": now},
            {"label": "Risk checked", "state": "done", "at": now},
            {"label": "Authorized", "state": "active"},
            {"label": "Processed", "state": "queued"},
            {"label": "Settled", "state": "queued"},
        ],
        "withdraw": [
            {"label": "Created", "state": "done", "at": now},
            {"label": "Risk checked", "state": "done", "at": now},
            {"label": "Authorized", "state": "active"},
            {"label": "Processed", "state": "queued"},
            {"label": "Settled", "state": "queued"},
        ],
        "deposit": [
            {"label": "Created", "state": "done", "at": now},
            {"label": "Funding source authorized", "state": "done", "at": now},
            {"label": "Awaiting partner confirmation", "state": "active"},
            {"label": "Credited", "state": "queued"},
        ],
        "convert": [
            {"label": "Quote accepted", "state": "done", "at": now},
            {"label": "Ledger entries posted", "state": "active"},
            {"label": "Completed", "state": "queued"},
        ],
        "card": [
            {"label": "Authorized", "state": "done", "at": now},
            {"label": "Held on balance", "state": "done", "at": now},
            {"label": "Capture", "state": "active"},
            {"label": "Settled", "state": "queued"},
        ],
        "merchant": [
            {"label": "Merchant identified", "state": "done", "at": now},
            {"label": "Authorized", "state": "done", "at": now},
            {"label": "Processed", "state": "active"},
            {"label": "Settled", "state": "queued"},
        ],
    }
    return tl.get(txn_type, [
        {"label": "Created", "state": "done", "at": now},
        {"label": "Processed", "state": "active"},
        {"label": "Completed", "state": "queued"},
    ])


def _mark_all_done(timeline: list[dict], at: int) -> list[dict]:
    return [{**s, "state": "done", "at": at} for s in timeline]


def _resolve_terminal(db: Session, t: Transaction, outcome: str, now: int) -> None:
    """Apply the partner's final answer to a transaction (money effects + timeline)."""
    from .models import Account

    if t.type == "card" and t.note == "hold_scenario":
        # §28: hotel hold — capture final $260, release $40 of the $300 hold
        t.status = "completed"
        t.completed_at = now
        t.amount = 26_000
        t.timeline = json.dumps([
            {"label": "Authorized", "state": "done", "at": t.created_at},
            {"label": "$300.00 held", "state": "done", "at": t.created_at},
            {"label": "Final capture $260.00", "state": "done", "at": now},
            {"label": "$40.00 released to Available", "state": "done", "at": now},
        ])
        t.note = "Final amount $260.00 · $40.00 hold released"
        acct = db.query(Account).filter(Account.user_id == t.user_id, Account.currency == "USD").first()
        if acct:
            apply_delta(db, t.user_id, "USD", available=4_000, held=-30_000)
        post(db, t.id, [Entry(f"user:{t.user_id}:USD", "USD", 4_000), Entry("house:hold_release", "USD", -4_000)])
        trace(db, t.user_id, "Ledger", "Hold released: $40.00 back to Available", txn_id=t.id, kind="ok")
        return

    if outcome == "completed":
        t.status = "completed"
        t.completed_at = now
        t.timeline = json.dumps(_mark_all_done(json.loads(t.timeline), now))
        if t.type == "deposit":
            # pending was incremented by t.amount at creation
            apply_delta(db, t.user_id, t.currency, available=t.amount, pending=-t.amount)
            post(db, t.id, [
                Entry(f"user:{t.user_id}:{t.currency}", t.currency, t.amount),
                Entry("partner:funding", t.currency, -t.amount),
            ])
            trace(db, t.user_id, "Reconciliation", "Deposit settled and credited", txn_id=t.id, kind="ok")
        elif t.type == "convert" and t.fx_from and t.fx_to:
            apply_delta(db, t.user_id, t.fx_to, available=t.amount)
            post(db, t.id, [
                Entry(f"user:{t.user_id}:{t.fx_to}", t.fx_to, t.amount),
                Entry("house:fx", t.fx_to, -t.amount),
            ])
            trace(db, t.user_id, "Ledger", "Paired FX entries settled", txn_id=t.id, kind="ok")
        elif t.type in ("send", "withdraw", "card", "merchant"):
            trace(db, t.user_id, "Settlement", f"{t.type} confirmed by partner", txn_id=t.id, kind="ok")
            trace(db, t.user_id, "Reconciliation", "Matched to ledger", txn_id=t.id, kind="ok")
            notify(
                db,
                t.user_id,
                "money" if t.type in ("send", "receive") else "payments" if t.type == "merchant" else "money",
                _completed_title(t),
                f"{format_minor(t.amount, t.currency)} {t.currency} · {t.counterparty}",
                txn_id=t.id,
            )
    elif outcome == "pending":
        t.status = "pending"
        t.resolve_at = now + 9000 + random.randint(0, 6000)
        t.planned_outcome = "completed"
        t.resolved = False
        notify(
            db,
            t.user_id,
            "payments",
            "Transfer processing",
            "Your money is safe. We're waiting for confirmation from the payment partner.",
            txn_id=t.id,
        )
        trace(db, t.user_id, "Partner", "Awaiting partner confirmation", txn_id=t.id, kind="warn")
    elif outcome == "unknown":
        t.status = "unknown"
        t.resolve_at = now + 12_000
        t.planned_outcome = "completed"
        t.resolved = False
        tl = json.loads(t.timeline)
        tl.append({"label": "Awaiting partner confirmation", "state": "active",
                   "note": "We are confirming the result. Do not retry unless instructed."})
        t.timeline = json.dumps(tl)
        notify(
            db,
            t.user_id,
            "payments",
            "Transaction status is being confirmed",
            "We don't yet have final confirmation from the payment rail. Your transaction remains protected while we reconcile it.",
            txn_id=t.id,
        )
        trace(db, t.user_id, "Partner", "No definitive answer — status UNKNOWN", txn_id=t.id, kind="warn")
    else:  # failed → restore funds (§64)
        t.status = "failed"
        t.completed_at = now
        tl = json.loads(t.timeline)
        for s in tl:
            if s.get("state") == "active":
                s["state"] = "failed"
                s["note"] = t.failure_reason
        t.timeline = json.dumps(tl)
        refund_amount, refund_ccy, from_pending = _refund_shape(t)
        if refund_amount > 0:
            if from_pending:
                apply_delta(db, t.user_id, refund_ccy, pending=-refund_amount)
            else:
                apply_delta(db, t.user_id, refund_ccy, available=refund_amount)
            post(db, t.id, [Entry(f"user:{t.user_id}:{refund_ccy}", refund_ccy, refund_amount), Entry("house:reversal", refund_ccy, -refund_amount)])
            trace(db, t.user_id, "Ledger", "Funds restored after failure", txn_id=t.id, kind="warn")
        notify(
            db,
            t.user_id,
            "payments",
            "Transfer failed",
            t.failure_reason or "The payment could not be completed. Your available balance has been restored.",
            txn_id=t.id,
        )


def _refund_shape(t: Transaction) -> tuple[int, str, bool]:
    if t.type == "deposit":
        return t.amount, t.currency, True
    if t.type == "withdraw":
        return t.amount + t.fee, t.currency, False
    if t.type in ("convert", "send"):
        return (t.fx_source_amount or 0) + t.fee, t.fx_from or t.currency, False
    if t.type in ("card", "merchant"):
        if t.fx_from:
            return t.fx_source_amount or 0, t.fx_from, False
        return t.amount, t.currency, False
    return 0, t.currency, False


def _completed_title(t: Transaction) -> str:
    return {
        "send": "Transfer sent",
        "withdraw": "Withdrawal completed",
        "card": "Card payment completed",
        "merchant": "Payment completed",
    }.get(t.type, "Transaction completed")


def run_sweep() -> None:
    """One reconciliation pass. Called every second by the startup task."""
    from .database import SessionLocal

    now = int(time.time() * 1000)
    db = SessionLocal()
    try:
        _advance_transactions(db, now)
        advance_shipping(db, now)
        _accrue_lp(db, now)
        _settle_lp_withdrawals(db, now)
        _advance_verification(db, now)
        _advance_cases(db, now)
        from .routers.disputes import advance_disputes

        advance_disputes(db, now)
        db.commit()
    except Exception:  # noqa: BLE001
        db.rollback()
        raise
    finally:
        db.close()


def _advance_transactions(db: Session, now: int) -> None:
    rows = (
        db.query(Transaction)
        .filter(
            Transaction.resolved == False,  # noqa: E712
            Transaction.resolve_at.isnot(None),
            Transaction.resolve_at <= now,
            Transaction.status.in_(["processing", "pending", "unknown", "held"]),
        )
        .all()
    )
    for t in rows:
        t.resolved = True
        try:
            _resolve_terminal(db, t, t.planned_outcome or "completed", now)
        except Exception:  # noqa: BLE001
            t.resolved = False
            raise


def _accrue_lp(db: Session, now: int) -> None:
    from .models import LPPosition, LPPool

    positions = db.query(LPPosition).filter(LPPosition.status == "active").all()
    for p in positions:
        pool = db.get(LPPool, p.pool_id)
        if pool is None:
            continue
        dt = min(now - p.last_accrual_at, 60_000)
        if dt < 500:
            continue
        accrual = int(round(p.principal * pool.indicative_yield * (dt / 31_536_000_000) * settings.LP_ACCRUAL_SCALE))
        if accrual > 0:
            p.unrealized += accrual
            p.last_accrual_at = now


def _settle_lp_withdrawals(db: Session, now: int) -> None:
    from .ledger import Entry, post as lpost
    from .models import Account, LPPosition

    rows = (
        db.query(LPTransaction)
        .filter(LPTransaction.status.in_(["pending", "queued"]), LPTransaction.eta.isnot(None), LPTransaction.eta <= now)
        .all()
    )
    for w in rows:
        w.status = "completed"
        w.type = "withdraw_executed"
        pos = db.get(LPPosition, w.position_id)
        ccy = pos.currency if pos else "USD"
        apply_delta(db, w.user_id, ccy, available=w.amount)
        lpost(db, w.id, [Entry(f"user:{w.user_id}:{ccy}", ccy, w.amount), Entry(f"pool:lp_{ccy.lower()}", ccy, -w.amount)])
        trace(db, w.user_id, "Liquidity", "LP withdrawal settled to available balance", kind="ok")
        notify(db, w.user_id, "lp", "Liquidity withdrawal completed",
               f"{format_minor(w.amount, ccy)} {ccy} returned to your available balance.")


def _advance_verification(db: Session, now: int) -> None:
    users = db.query(User).filter(User.verification == "in_progress").all()
    for u in users:
        if u.verification_submitted_at and now - u.verification_submitted_at > 8000:
            u.verification = "verified"
            u.kyc_tier = 2
            notify(db, u.id, "account", "You're verified", "Identity checks passed. All product limits unlocked.")
            trace(db, u.id, "Identity", "KYC cleared · tier 2 unlocked", kind="ok")


def _advance_cases(db: Session, now: int) -> None:
    cases = db.query(SupportCase).filter(SupportCase.status != "resolved").all()
    for c in cases:
        age = now - c.created_at
        updates = json.loads(c.updates_json)
        if c.status == "open" and age > 12_000:
            c.status = "investigating"
            updates.append({"at": now, "text": "Partner confirmation requested.", "by": "Elsewhere"})
            c.updates_json = json.dumps(updates)
        elif c.status == "investigating" and age > 30_000:
            c.status = "resolved"
            updates.append({"at": now, "text": "Resolved. The counterparty confirmed the original instruction.", "by": "Elsewhere"})
            c.updates_json = json.dumps(updates)


def rid(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"
