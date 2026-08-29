"""Disputes (§30): card/merchant transaction problems become investigation cases.

Lifecycle (honest-state product):
    open → investigating → awaiting_partner → resolved_refund | resolved_rejected
    open|investigating → withdrawn (user cancels)

Outcomes are deterministic by category so the demo shows both paths:
    refundable    — fraudulent, unauthorized, duplicate_charge, merchant_error
    non-refundable — not_received, other (merchant proof of fulfillment wins)

A refund outcome credits a NEW linked refund transaction (§29) — the
original transaction row is never mutated.
"""
from __future__ import annotations

import json
import time

from fastapi import APIRouter, HTTPException

from ..auth import DbDep, UserDep
from ..ledger import Entry, post
from ..models import Account, Dispute, SupportCase, Transaction
from ..money import format_minor
from ..notify import notify, trace
from ..simulator import rid

router = APIRouter(tags=["disputes"])

CATEGORIES: dict[str, str] = {
    "fraudulent": "I didn't make this payment",
    "unauthorized": "I don't recognize this merchant",
    "duplicate_charge": "I was charged twice",
    "merchant_error": "I was charged the wrong amount",
    "not_received": "I never received what I paid for",
    "other": "Something else went wrong",
}

REFUNDABLE = {"fraudulent", "unauthorized", "duplicate_charge", "merchant_error"}

# investigation stage timings (prototype compression)
STAGE_INVESTIGATE_MS = 6_000
STAGE_PARTNER_MS = 12_000
STAGE_RESOLVE_MS = 12_000


def _now() -> int:
    return int(time.time() * 1000)


def _updates(d: Dispute) -> list[dict]:
    return json.loads(d.updates_json or "[]")


def _append(db: DbDep, d: Dispute, text: str, by: str) -> None:
    ups = _updates(d)
    ups.append({"at": _now(), "text": text, "by": by})
    d.updates_json = json.dumps(ups)


def _dispute_out(d: Dispute, t: Transaction | None) -> dict:
    from ..money import format_minor

    txn_summary = None
    if t is not None:
        txn_summary = {
            "id": t.id,
            "reference": t.reference,
            "counterparty": t.counterparty,
            "amount": t.amount,
            "currency": t.currency,
            "amount_label": format_minor(t.amount, t.currency),
            "status": t.status,
            "created_at": t.created_at,
        }
    return {
        "id": d.id,
        "txn_id": d.txn_id,
        "category": d.category,
        "category_label": CATEGORIES.get(d.category, d.category),
        "description": d.description,
        "status": d.status,
        "created_at": d.created_at,
        "updates": _updates(d),
        "transaction": txn_summary,
    }


def _get_dispute(db: DbDep, user_id: str, dispute_id: str) -> Dispute:
    d = db.query(Dispute).filter(Dispute.id == dispute_id, Dispute.user_id == user_id).first()
    if d is None:
        raise HTTPException(404, "Dispute not found")
    return d


@router.get("/disputes")
def list_disputes(db: DbDep, user: UserDep):
    rows = (
        db.query(Dispute)
        .filter(Dispute.user_id == user.id)
        .order_by(Dispute.created_at.desc())
        .all()
    )
    txns = {t.id: t for t in db.query(Transaction).filter(Transaction.user_id == user.id).all()}
    return {"disputes": [_dispute_out(d, txns.get(d.txn_id)) for d in rows]}


@router.get("/disputes/{dispute_id}")
def dispute_detail(dispute_id: str, db: DbDep, user: UserDep):
    d = _get_dispute(db, user.id, dispute_id)
    t = db.query(Transaction).filter(Transaction.id == d.txn_id).first()
    return _dispute_out(d, t)


@router.post("/disputes")
def open_dispute(body: dict, db: DbDep, user: UserDep):
    txn_id = str(body.get("txn_id", ""))
    category = str(body.get("category", ""))
    description = str(body.get("description", "")).strip()

    if category not in CATEGORIES:
        raise HTTPException(422, f"Unknown dispute category. Choose one of: {', '.join(CATEGORIES)}.")
    t = db.query(Transaction).filter(Transaction.id == txn_id, Transaction.user_id == user.id).first()
    if t is None:
        raise HTTPException(404, "Transaction not found")
    if t.type not in ("card", "merchant"):
        raise HTTPException(409, "Disputes apply to card and merchant payments — use Support for transfer issues.")
    if t.status != "completed":
        raise HTTPException(409, "Only completed payments can be disputed right now.")
    dupe = (
        db.query(Dispute)
        .filter(
            Dispute.user_id == user.id,
            Dispute.txn_id == txn_id,
            Dispute.status.notin_(["resolved_refund", "resolved_rejected", "withdrawn"]),
        )
        .first()
    )
    if dupe is not None:
        raise HTTPException(409, f"This transaction already has an active dispute ({dupe.id}).")

    now = _now()
    d = Dispute(
        id=rid("dsp"), user_id=user.id, txn_id=txn_id, category=category,
        description=description, status="open", created_at=now,
        updates_json=json.dumps([
            {"at": now, "text": f"Dispute received · {CATEGORIES[category]}.", "by": "You"},
            {"at": now, "text": "Card network investigation started. No action needed from you yet.", "by": "Elsewhere"},
        ]),
    )
    db.add(d)
    c = SupportCase(
        id=rid("case"), user_id=user.id, subject=f"Dispute · {CATEGORIES[category]}", category="dispute",
        status="investigating", created_at=now, txn_id=txn_id,
        updates_json=json.dumps([
            {"at": now, "text": f"Dispute case opened against {t.reference}.", "by": "Elsewhere"},
        ]),
    )
    db.add(c)
    trace(db, user.id, "Support", f"Dispute opened on {t.reference} ({category})", txn_id=t.id, kind="warn")
    notify(db, user.id, "payments", "Dispute opened",
           f"We're investigating {format_minor(t.amount, t.currency)} {t.currency} at {t.counterparty}. "
           f"We'll update you as the case moves.")
    db.commit()
    db.refresh(d)
    return _dispute_out(d, t)


@router.post("/disputes/{dispute_id}/messages")
def add_message(dispute_id: str, body: dict, db: DbDep, user: UserDep):
    d = _get_dispute(db, user.id, dispute_id)
    if d.status in ("resolved_refund", "resolved_rejected", "withdrawn"):
        raise HTTPException(409, "This dispute is closed — open a support case for follow-ups.")
    text = str(body.get("text", "")).strip()
    if not text:
        raise HTTPException(422, "Message can't be empty.")
    _append(db, d, text, "You")
    trace(db, user.id, "Support", "Customer added evidence to dispute", txn_id=d.txn_id)
    db.commit()
    return _dispute_out(d, db.query(Transaction).filter(Transaction.id == d.txn_id).first())


@router.post("/disputes/{dispute_id}/cancel")
def cancel_dispute(dispute_id: str, db: DbDep, user: UserDep):
    d = _get_dispute(db, user.id, dispute_id)
    if d.status not in ("open", "investigating"):
        raise HTTPException(409, "This dispute has already gone to the network and can't be withdrawn.")
    d.status = "withdrawn"
    _append(db, d, "Dispute withdrawn at your request.", "You")
    case = (
        db.query(SupportCase)
        .filter(SupportCase.user_id == user.id, SupportCase.txn_id == d.txn_id, SupportCase.category == "dispute")
        .order_by(SupportCase.created_at.desc())
        .first()
    )
    if case is not None and case.status != "resolved":
        case.status = "resolved"
        ups = json.loads(case.updates_json)
        ups.append({"at": _now(), "text": "Customer withdrew the dispute. Case closed.", "by": "Elsewhere"})
        case.updates_json = json.dumps(ups)
    trace(db, user.id, "Support", "Dispute withdrawn by customer", txn_id=d.txn_id)
    db.commit()
    return _dispute_out(d, db.query(Transaction).filter(Transaction.id == d.txn_id).first())


# ---------------------------------------------------------------- sweep

def _resolve_as_refund(db: DbDep, d: Dispute, t: Transaction, now: int) -> None:
    """Provisional credit as a NEW linked refund transaction (§29/§30)."""
    already = (
        db.query(Transaction)
        .filter(
            Transaction.user_id == d.user_id,
            Transaction.type == "refund",
            Transaction.linked_txn_id == t.id,
            Transaction.status != "failed",
        )
        .first()
    )
    d.status = "resolved_refund"
    if already is not None:
        _append(db, d, f"Provisional credit issued earlier ({already.reference}). Case resolved in your favor.", "Elsewhere")
        return
    ccy = t.fx_from if t.fx_from else t.currency
    amount = t.fx_source_amount if t.fx_from else t.amount
    refund = Transaction(
        id=rid("txn"), user_id=d.user_id, idempotency_key=f"dispute-refund:{d.id}",
        type="refund", status="completed", direction="in",
        amount=amount, currency=ccy, fee=0,
        counterparty=t.counterparty, counterparty_detail="Dispute resolution · provisional credit",
        reference=f"RF-{now % 10_000_000:06d}", card_id=t.card_id, linked_txn_id=t.id,
        created_at=now, completed_at=now, resolved=True,
        note=f"Dispute {d.id}",
        timeline=json.dumps([
            {"label": "Network ruled in your favor", "state": "done", "at": now},
            {"label": "Provisional credit issued", "state": "done", "at": now},
        ]),
    )
    db.add(refund)
    acct = db.query(Account).filter(Account.user_id == d.user_id, Account.currency == ccy).first()
    if acct is not None:
        from ..ledger import apply_delta

        apply_delta(db, d.user_id, ccy, available=amount)
    post(db, refund.id, [
        Entry(f"user:{d.user_id}:{ccy}", ccy, amount),
        Entry("merchant:recv", ccy, -amount),
    ])
    _append(db, d, f"Network ruled in your favor. {format_minor(amount, ccy)} {ccy} credited as {refund.reference}.", "Elsewhere")
    notify(db, d.user_id, "payments", "Dispute resolved — refund issued",
           f"{format_minor(amount, ccy)} {ccy} has been credited for {t.reference}.")
    trace(db, d.user_id, "Support", f"Dispute {d.id} resolved → provisional credit", txn_id=refund.id, kind="ok")


def _resolve_as_rejected(db: DbDep, d: Dispute, t: Transaction, now: int) -> None:
    d.status = "resolved_rejected"
    _append(db, d,
            "The merchant provided proof of fulfillment, so the network kept the charge. "
            "You can reply on the linked support case if you have new evidence.", "Elsewhere")
    notify(db, d.user_id, "payments", "Dispute closed — charge stands",
           f"The network sided with {t.counterparty} on {t.reference}. The charge remains.")
    trace(db, d.user_id, "Support", f"Dispute {d.id} resolved → merchant proof accepted", txn_id=t.id, kind="warn")


def _case_resolve(db: DbDep, d: Dispute, now: int) -> None:
    case = (
        db.query(SupportCase)
        .filter(SupportCase.user_id == d.user_id, SupportCase.txn_id == d.txn_id, SupportCase.category == "dispute")
        .order_by(SupportCase.created_at.desc())
        .first()
    )
    if case is not None and case.status != "resolved":
        case.status = "resolved"
        ups = json.loads(case.updates_json)
        ups.append({"at": now, "text": f"Dispute {d.id} closed ({d.status}).", "by": "Elsewhere"})
        case.updates_json = json.dumps(ups)


def advance_disputes(db: DbDep, now: int) -> None:
    """Deadline-driven dispute progression — called from the 1s sweep."""
    rows = db.query(Dispute).filter(
        Dispute.status.in_(["open", "investigating", "awaiting_partner"])
    ).all()
    for d in rows:
        age = now - d.created_at
        t = db.query(Transaction).filter(Transaction.id == d.txn_id).first()
        if d.status == "open" and age > STAGE_INVESTIGATE_MS:
            d.status = "investigating"
            _append(db, d, "Evidence packet assembled and sent to the merchant's acquirer.", "Card network")
        elif d.status == "investigating" and age > STAGE_INVESTIGATE_MS + STAGE_PARTNER_MS:
            d.status = "awaiting_partner"
            _append(db, d, "Merchant has 10 days to respond. Provisional rules apply while we wait.", "Card network")
        elif d.status == "awaiting_partner" and age > STAGE_INVESTIGATE_MS + STAGE_PARTNER_MS + STAGE_RESOLVE_MS:
            if t is None:
                d.status = "resolved_rejected"
                continue
            if d.category in REFUNDABLE:
                _resolve_as_refund(db, d, t, now)
            else:
                _resolve_as_rejected(db, d, t, now)
            _case_resolve(db, d, now)
