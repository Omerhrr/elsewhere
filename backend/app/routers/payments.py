"""Money movement: sends, converts, funding, payouts, recipients (§9–16, §62–66)."""
from __future__ import annotations

import json
import random
import time
import uuid

from fastapi import APIRouter, Header, HTTPException
from sqlalchemy.exc import IntegrityError

from ..auth import DbDep, UserDep
from ..config import settings
from ..fx import ConsumedQuote, ExpiredQuote, create_quote, get_live_quote
from ..ledger import Entry, apply_delta, debit_available, post
from ..locks import user_money_lock
from ..models import Account, Quote, Recipient, Transaction
from ..money import convert_minor, deposit_fee, format_minor, live_rate, precision, transfer_fee, withdraw_fee, FEES
from ..notify import notify, trace
from ..schemas import (
    ConvertIn,
    DepositIn,
    ExecuteConvertIn,
    ExecuteSendIn,
    IncomingIn,
    PaymentRequestIn,
    QuoteOut,
    RecipientIn,
    RecipientListOut,
    RecipientOut,
    SendPlanIn,
    TxnOut,
    WithdrawIn,
)
from ..simulator import _outcome, rid, timeline_for
from .me import bump_limit, check_limit, usd_equiv

router = APIRouter(tags=["payments"])


def _acct(db: DbDep, user: UserDep, ccy: str) -> Account:
    a = db.query(Account).filter(Account.user_id == user.id, Account.currency == ccy).first()
    if a is None:
        raise HTTPException(404, f"No {ccy} account")
    if a.status == "coming_soon":
        raise HTTPException(409, f"{ccy} is coming soon — not yet operable")
    return a


def _is_first_real_send(db: DbDep, user_id: str) -> bool:
    return not (
        db.query(Transaction)
        .filter(Transaction.user_id == user_id, Transaction.type == "send", Transaction.is_seed == False)  # noqa: E712
        .first()
    )


# ---------------------------------------------------------------- quotes

@router.post("/sends/plan", response_model=QuoteOut)
def send_plan(body: SendPlanIn, db: DbDep, user: UserDep):
    recipient = db.query(Recipient).filter(Recipient.id == body.recipient_id, Recipient.user_id == user.id).first()
    if recipient is None:
        raise HTTPException(404, "Recipient not found")
    _acct(db, user, body.src)
    q = create_quote(db, user.id, body.src, body.dst, body.amount, purpose="send")
    return QuoteOut(
        id=q.id, src=q.src, dst=q.dst, rate=q.rate, source_amount=q.source_amount,
        dest_amount=q.dest_amount, fee=q.fee, created_at=q.created_at, expires_at=q.expires_at,
    )


@router.post("/converts/plan", response_model=QuoteOut)
def convert_plan(body: ConvertIn, db: DbDep, user: UserDep):
    _acct(db, user, body.src)
    _acct(db, user, body.dst)
    q = create_quote(db, user.id, body.src, body.dst, body.amount, purpose="convert")
    return QuoteOut(
        id=q.id, src=q.src, dst=q.dst, rate=q.rate, source_amount=q.source_amount,
        dest_amount=q.dest_amount, fee=q.fee, created_at=q.created_at, expires_at=q.expires_at,
    )


# ---------------------------------------------------------------- send (§9, §66)

@router.post("/sends", response_model=TxnOut)
def execute_send(
    body: ExecuteSendIn,
    db: DbDep,
    user: UserDep,
    idempotency_key: str | None = Header(None, alias="Idempotency-Key"),
):
    recipient = db.query(Recipient).filter(Recipient.id == body.recipient_id, Recipient.user_id == user.id).first()
    if recipient is None:
        raise HTTPException(404, "Recipient not found")

    # §66: idempotency collapse happens BEFORE quote validation — a client
    # retrying with the same key must get the original result even though its
    # first attempt consumed the quote.
    idem = idempotency_key or f"send:{body.quote_id}:{recipient.id}"
    existing = db.query(Transaction).filter(
        Transaction.user_id == user.id, Transaction.idempotency_key == idem
    ).first()
    if existing is not None:
        q0 = db.query(Quote).filter(Quote.id == body.quote_id, Quote.user_id == user.id).first()
        if q0 is not None:
            same_payload = (
                existing.fx_source_amount == q0.source_amount
                and existing.amount == q0.dest_amount
                and existing.fee == q0.fee
                and existing.counterparty == recipient.name
                and existing.fx_from == q0.src
            )
            if not same_payload:
                raise HTTPException(
                    422,
                    "Idempotency-Key was already used with a different request. "
                    "Send a new request with a fresh key.",
                )
        return TxnOut.from_model(existing)

    try:
        q = get_live_quote(db, user.id, body.quote_id)
    except ExpiredQuote:
        raise HTTPException(410, "This quote has expired. Get a new rate to continue.")  # noqa: B904
    except ConsumedQuote:
        raise HTTPException(409, "This quote was already used.")  # noqa: B904
    except LookupError:
        raise HTTPException(404, "Quote not found")  # noqa: B904

    # §45: policy check runs before any funds move.
    check_limit(db, user.id, "daily_send", usd_equiv(q.source_amount, q.src))

    with user_money_lock(user.id):
        _acct(db, user, q.src)  # existence + operability guard (404/409)
        debit = q.source_amount + q.fee
        if not debit_available(db, user.id, q.src, debit):
            raise HTTPException(
                400,
                f"Insufficient available funds. You need {format_minor(debit, q.src)} available in {q.src}.",
            )

        now = int(time.time() * 1000)
        outcome_kind, resolve_in = _outcome(_is_first_real_send(db, user.id))
        failure_reason = (
            "The receiving bank rejected the instruction. Your available balance has been restored."
            if outcome_kind == "failed" else None
        )
        txn = Transaction(
            id=rid("txn"), user_id=user.id, idempotency_key=idem,
            type="send", status="processing", direction="out",
            amount=q.dest_amount, currency=q.dst, fee=q.fee,
            counterparty=recipient.name, counterparty_detail=recipient.detail,
            reference=f"EW-{uuid.uuid4().hex[:6].upper()}", note=body.note,
            fx_from=q.src, fx_to=q.dst, fx_rate=q.rate,
            fx_source_amount=q.source_amount, fx_dest_amount=q.dest_amount,
            created_at=now, resolve_at=now + resolve_in,
            planned_outcome=outcome_kind, failure_reason=failure_reason,
            timeline=json.dumps(timeline_for("send", now)),
        )
        db.add(txn)

        q.consumed = True
        try:
            post(db, txn.id, [
                Entry(f"user:{user.id}:{q.src}", q.src, -debit),
                Entry("house:settlement", q.src, debit),
            ])
        except ValueError as e:
            db.rollback()
            raise HTTPException(500, str(e)) from e
        bump_limit(db, user.id, "daily_send", usd_equiv(q.source_amount, q.src))

        trace(db, user.id, "Risk / policy", f"Send to {recipient.name} passed policy checks", txn_id=txn.id, kind="ok")
        trace(db, user.id, "Money Engine", f"Debit {format_minor(debit, q.src)} {q.src}", txn_id=txn.id)
        trace(db, user.id, "Ledger", "Double-entry posted · hold created", txn_id=txn.id)
        trace(db, user.id, "Routing", f"Partner rail selected for {q.dst} payout", txn_id=txn.id)
        trace(db, user.id, "Partner", f"Instruction sent to {q.dst} payout partner", txn_id=txn.id)

        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            existing = db.query(Transaction).filter(
                Transaction.user_id == user.id, Transaction.idempotency_key == idem
            ).first()
            if existing:
                return TxnOut.from_model(existing)
            raise HTTPException(500, "Could not create transfer")  # noqa: B904
        db.refresh(txn)
        return TxnOut.from_model(txn)


# ---------------------------------------------------------------- convert (§11)

@router.post("/converts", response_model=TxnOut)
def execute_convert(body: ExecuteConvertIn, db: DbDep, user: UserDep):
    try:
        q = get_live_quote(db, user.id, body.quote_id)
    except ExpiredQuote:
        raise HTTPException(410, "This quote has expired. Never executed against an expired rate — get a new quote.")  # noqa: B904
    except ConsumedQuote:
        raise HTTPException(409, "This quote was already used.")  # noqa: B904
    except LookupError:
        raise HTTPException(404, "Quote not found")  # noqa: B904

    check_limit(db, user.id, "conversion", usd_equiv(q.source_amount, q.src))

    with user_money_lock(user.id):
        _acct(db, user, q.src)
        debit = q.source_amount + q.fee
        if not debit_available(db, user.id, q.src, debit):
            raise HTTPException(400, "Insufficient available funds for this conversion.")

        now = int(time.time() * 1000)
        idem = f"convert:{q.id}"
        existing = db.query(Transaction).filter(
            Transaction.user_id == user.id, Transaction.idempotency_key == idem
        ).first()
        if existing is not None:
            return TxnOut.from_model(existing)

        txn = Transaction(
            id=rid("txn"), user_id=user.id, idempotency_key=idem,
            type="convert", status="processing", direction="in",
            amount=q.dest_amount, currency=q.dst, fee=q.fee,
            counterparty=f"{q.src} → {q.dst}",
            reference=f"FX-{uuid.uuid4().hex[:6].upper()}",
            fx_from=q.src, fx_to=q.dst, fx_rate=q.rate,
            fx_source_amount=q.source_amount, fx_dest_amount=q.dest_amount,
            created_at=now, resolve_at=now + 1800, planned_outcome="completed",
            timeline=json.dumps(timeline_for("convert", now)),
        )
        db.add(txn)
        q.consumed = True
        post(db, txn.id, [
            Entry(f"user:{user.id}:{q.src}", q.src, -debit),
            Entry("house:settlement", q.src, debit),
        ])
        bump_limit(db, user.id, "conversion", usd_equiv(q.source_amount, q.src))
        trace(db, user.id, "Money Engine",
              f"Convert {format_minor(q.source_amount, q.src)} {q.src} → {format_minor(q.dest_amount, q.dst)} {q.dst}",
              txn_id=txn.id)
        trace(db, user.id, "Ledger", "Paired ledger entries posted", txn_id=txn.id)
        trace(db, user.id, "Liquidity", f"Sourced from corridor liquidity ({q.src}→{q.dst})", txn_id=txn.id, kind="ok")
        db.commit()
        db.refresh(txn)
        return TxnOut.from_model(txn)


# ---------------------------------------------------------------- funding / payout (§12–13)

@router.post("/deposits", response_model=TxnOut)
def deposit(body: DepositIn, db: DbDep, user: UserDep):
    acct = _acct(db, user, body.currency)
    fee = deposit_fee(body.amount, body.method)
    credit = body.amount - fee
    now = int(time.time() * 1000)
    method_label = {"bank": "Bank transfer", "card": "Debit card funding", "local": "Local payment method"}[body.method]
    outcome_kind, resolve_in = ("pending", 12_000 + random.randint(0, 6000)) if body.method == "bank" else ("completed", 2_200 + random.randint(0, 1500))
    txn = Transaction(
        id=rid("txn"), user_id=user.id, idempotency_key=f"deposit:{now}:{uuid.uuid4().hex[:4]}",
        type="deposit", status="processing", direction="in",
        amount=credit, currency=body.currency, fee=fee,
        counterparty=method_label,
        reference=f"DP-{uuid.uuid4().hex[:6].upper()}",
        created_at=now, resolve_at=now + resolve_in, planned_outcome=outcome_kind,
        timeline=json.dumps(timeline_for("deposit", now)),
    )
    db.add(txn)
    apply_delta(db, user.id, body.currency, pending=credit)
    trace(db, user.id, "Money Engine", f"Funding instruction via {body.method}", txn_id=txn.id)
    trace(db, user.id, "Partner", f"Waiting on {body.method} settlement", txn_id=txn.id)
    db.commit()
    db.refresh(txn)
    return TxnOut.from_model(txn)


@router.post("/withdrawals", response_model=TxnOut)
def withdraw(body: WithdrawIn, db: DbDep, user: UserDep):
    with user_money_lock(user.id):
        acct = _acct(db, user, body.currency)
        fee = withdraw_fee(body.currency)
        total = body.amount + fee
        if not debit_available(db, user.id, body.currency, total):
            raise HTTPException(400, "Insufficient available funds for this withdrawal.")
        now = int(time.time() * 1000)
        outcome_kind, resolve_in = _outcome(False)
        failure_reason = (
            "Payout partner rejected the instruction. Your available balance has been restored."
            if outcome_kind == "failed" else None
        )
        txn = Transaction(
            id=rid("txn"), user_id=user.id, idempotency_key=f"withdraw:{now}:{uuid.uuid4().hex[:4]}",
            type="withdraw", status="processing", direction="out",
            amount=body.amount, currency=body.currency, fee=fee,
            counterparty="Linked bank account •••• 7041",
            reference=f"WD-{uuid.uuid4().hex[:6].upper()}",
            created_at=now, resolve_at=now + resolve_in,
            planned_outcome=outcome_kind, failure_reason=failure_reason,
            timeline=json.dumps(timeline_for("withdraw", now)),
        )
        db.add(txn)
        post(db, txn.id, [
            Entry(f"user:{user.id}:{body.currency}", body.currency, -total),
            Entry("house:settlement", body.currency, total),
        ])
        trace(db, user.id, "Money Engine", f"Payout {format_minor(body.amount, body.currency)} {body.currency} initiated", txn_id=txn.id)
        trace(db, user.id, "Routing", "Payout engine selected rail", txn_id=txn.id)
        db.commit()
        db.refresh(txn)
        return TxnOut.from_model(txn)


# ---------------------------------------------------------------- incoming + requests (§10)

@router.post("/incoming", response_model=TxnOut)
def simulate_incoming(body: IncomingIn, db: DbDep, user: UserDep):
    acct = _acct(db, user, body.currency)
    now = int(time.time() * 1000)
    senders = ["Maya Chen", "Daniel Reyes", "Amara Obi"]
    name = body.from_name or random.choice(senders)
    txn = Transaction(
        id=rid("txn"), user_id=user.id, idempotency_key=f"in:{now}:{uuid.uuid4().hex[:4]}",
        type="receive", status="completed", direction="in",
        amount=body.amount, currency=body.currency, fee=0,
        counterparty=name, counterparty_detail=f"Elsewhere user · from {name}",
        reference=f"EW-{uuid.uuid4().hex[:6].upper()}",
        created_at=now, completed_at=now, resolved=True,
        timeline=json.dumps([{"label": "Received", "state": "done", "at": now},
                             {"label": "Credited", "state": "done", "at": now}]),
    )
    db.add(txn)
    apply_delta(db, user.id, body.currency, available=body.amount)
    post(db, txn.id, [
        Entry(f"user:{user.id}:{body.currency}", body.currency, body.amount),
        Entry("partner:in", body.currency, -body.amount),
    ])
    trace(db, user.id, "Ledger", f"Credit {format_minor(body.amount, body.currency)} {body.currency} from {name}", txn_id=txn.id, kind="ok")
    trace(db, user.id, "Reconciliation", "Incoming credit matched to ledger", txn_id=txn.id, kind="ok")
    notify(db, user.id, "money", "Money received",
           f"{format_minor(body.amount, body.currency)} {body.currency} from {name}.", txn_id=txn.id)
    db.commit()
    db.refresh(txn)
    return TxnOut.from_model(txn)


@router.post("/payment-requests", response_model=dict)
def payment_request(body: PaymentRequestIn, db: DbDep, user: UserDep):
    ref = f"REQ-{uuid.uuid4().hex[:6].upper()}"
    notify(db, user.id, "payments", "Payment request created",
           f"Requested {format_minor(body.amount, body.currency)} {body.currency} from {body.name}. "
           f"The request expires in 7 days. Link: elsewhere.link/{ref}")
    trace(db, user.id, "Money Engine", f"Payment request issued to {body.name}")
    db.commit()
    return {"reference": ref, "link": f"https://elsewhere.link/r/{ref}"}


# ---------------------------------------------------------------- recipients (§15–16)

@router.get("/recipients", response_model=RecipientListOut)
def list_recipients(db: DbDep, user: UserDep, q: str | None = None):
    query = db.query(Recipient).filter(Recipient.user_id == user.id)
    if q:
        query = query.filter(Recipient.name.ilike(f"%{q}%"))
    rows = query.order_by(Recipient.created_at.desc()).all()
    return RecipientListOut(recipients=[RecipientOut(
        id=r.id, name=r.name, kind=r.kind, currency=r.currency, detail=r.detail,
        last4=r.last4, bank=r.bank, verified=r.verified, avatar_hue=r.avatar_hue,
    ) for r in rows])


@router.post("/recipients", response_model=RecipientOut)
def add_recipient(body: RecipientIn, db: DbDep, user: UserDep):
    r = Recipient(
        id=rid("rcp"), user_id=user.id, name=body.name, kind=body.kind,
        currency=body.currency, detail=body.detail, last4=body.last4,
        bank=body.bank, verified=False, avatar_hue=random.randint(0, 359),
    )
    db.add(r)
    trace(db, user.id, "Identity", f"Recipient validation queued: {r.name}")
    db.commit()
    db.refresh(r)
    return RecipientOut(
        id=r.id, name=r.name, kind=r.kind, currency=r.currency, detail=r.detail,
        last4=r.last4, bank=r.bank, verified=r.verified, avatar_hue=r.avatar_hue,
    )
