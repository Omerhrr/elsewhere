"""Cards (§21–31) + Merchant payments (§32–35)."""
from __future__ import annotations

import json
import random
import time
import uuid

from fastapi import APIRouter, HTTPException

from ..auth import DbDep, UserDep
from ..ledger import Entry, apply_delta, debit_available, hold_funds, post
from ..locks import user_money_lock
from ..models import Account, Card, Transaction
from ..money import FEES, convert_minor, format_minor, live_rate
from ..notify import notify, trace
from ..schemas import (
    CardListOut,
    CardOut,
    ControlPatchIn,
    LinksOut,
    MerchantOut,
    MerchantsOut,
    OkOut,
    PhysicalCardIn,
    RefundSimIn,
    ReplaceIn,
    TxnOut,
)
from ..simulator import _outcome, rid, timeline_for
from .me import bump_limit, usd_equiv

router = APIRouter(tags=["cards"])

QR_MERCHANTS = [
    {"name": "Osborn Pharmacy", "currency": "NGN", "preset_amount": 1_250_000},
    {"name": "Ridgeway Books", "currency": "USD", "preset_amount": 24_500},
    {"name": "Casa Verde Restaurant", "currency": "EUR", "preset_amount": 64_000},
]

PAY_LINKS = [
    {"name": "ABC Store", "currency": "NGN", "amount": 50_000_000},
    {"name": "Kite Tutoring", "currency": "USD", "amount": 80_000},
    {"name": "Vela Design Studio", "currency": "EUR", "amount": 120_000},
]

DEMO_MERCHANTS = [
    {"name": "Breeze Mart", "category": "Groceries", "currency": "USD"},
    {"name": "Lagos Coffee Co.", "category": "Cafés", "currency": "NGN"},
    {"name": "Aurora Hotels", "category": "Travel", "currency": "USD"},
    {"name": "Metro Transit", "category": "Transport", "currency": "EUR"},
    {"name": "Nova Electronics", "category": "Electronics", "currency": "USD"},
    {"name": "Sahara Bistro", "category": "Restaurants", "currency": "EUR"},
]

SHIPPING_STEPS = ["Ordered", "Prepared", "Shipped", "Out for delivery", "Delivered", "Activated"]


def _get_card(db: DbDep, user: UserDep, card_id: str) -> Card:
    c = db.query(Card).filter(Card.id == card_id, Card.user_id == user.id).first()
    if c is None:
        raise HTTPException(404, "Card not found")
    return c


@router.get("/cards", response_model=CardListOut)
def list_cards(db: DbDep, user: UserDep):
    rows = db.query(Card).filter(Card.user_id == user.id).order_by(Card.created_at.desc()).all()
    return CardListOut(cards=[CardOut.from_model(c) for c in rows])


@router.post("/cards/virtual", response_model=CardOut)
def create_virtual(db: DbDep, user: UserDep):
    c = Card(
        id=rid("card"), user_id=user.id, label="Virtual card", kind="virtual",
        last4=str(random.randint(1000, 9999)), expiry="09/29", cvv=str(random.randint(100, 999)),
        status="active", currency="USD",
        controls_json=json.dumps({"online": True, "atm": False, "contactless": True,
                                  "international": True, "monthly_limit": 200_000_00}),
    )
    db.add(c)
    trace(db, user.id, "Money Engine", f"Virtual card •••• {c.last4} issued", kind="ok")
    notify(db, user.id, "cards", "Virtual card created",
           f"Your new virtual card •••• {c.last4} is ready to spend.")
    db.commit()
    db.refresh(c)
    return CardOut.from_model(c)


@router.post("/cards/physical", response_model=CardOut)
def order_physical(body: PhysicalCardIn, db: DbDep, user: UserDep):
    now = int(time.time() * 1000)
    c = Card(
        id=rid("card"), user_id=user.id, label=body.label, kind="physical",
        last4=str(random.randint(1000, 9999)), expiry="09/29", cvv=str(random.randint(100, 999)),
        status="ordered", currency="USD",
        controls_json=json.dumps({"online": True, "atm": True, "contactless": True,
                                  "international": True, "monthly_limit": 500_000_00}),
        shipping_json=json.dumps({
            "courier": "GlobalPost Express", "eta": now + 5 * 24 * 3_600_000, "status": "ordered",
            "steps": [{"label": s, "state": "done" if s == "Ordered" else "queued",
                       **({"at": now} if s == "Ordered" else {})} for s in SHIPPING_STEPS],
        }),
    )
    db.add(c)
    notify(db, user.id, "cards", "Physical card ordered",
           f"Your {body.label} is being prepared. Delivery in about 5 business days.")
    db.commit()
    db.refresh(c)
    return CardOut.from_model(c)


@router.post("/cards/{card_id}/activate", response_model=OkOut)
def activate(card_id: str, db: DbDep, user: UserDep):
    c = _get_card(db, user, card_id)
    c.status = "active"
    if c.shipping_json:
        s = json.loads(c.shipping_json)
        for step in s.get("steps", []):
            if step["label"] == "Activated":
                step["state"] = "done"
                step["at"] = int(time.time() * 1000)
        c.shipping_json = json.dumps(s)
    db.commit()
    return OkOut()


@router.post("/cards/{card_id}/freeze", response_model=OkOut)
def freeze(card_id: str, db: DbDep, user: UserDep):
    c = _get_card(db, user, card_id)
    c.frozen = True
    c.status = "frozen"
    notify(db, user.id, "security", "Card frozen",
           f"Card •••• {c.last4} frozen. New authorizations will be blocked.", sensitive=True)
    db.commit()
    return OkOut()


@router.post("/cards/{card_id}/unfreeze", response_model=OkOut)
def unfreeze(card_id: str, db: DbDep, user: UserDep):
    c = _get_card(db, user, card_id)
    c.frozen = False
    c.status = "active"
    notify(db, user.id, "security", "Card unfrozen",
           f"Card •••• {c.last4} is active again.", sensitive=True)
    db.commit()
    return OkOut()


@router.patch("/cards/{card_id}/controls", response_model=OkOut)
def patch_controls(card_id: str, body: ControlPatchIn, db: DbDep, user: UserDep):
    c = _get_card(db, user, card_id)
    controls = json.loads(c.controls_json or "{}")
    controls[body.key] = body.value
    c.controls_json = json.dumps(controls)
    db.commit()
    return OkOut()


@router.post("/cards/{card_id}/wallet", response_model=OkOut)
def add_wallet(card_id: str, db: DbDep, user: UserDep):
    c = _get_card(db, user, card_id)
    c.wallet_added = True
    db.commit()
    return OkOut()


@router.post("/cards/{card_id}/replace", response_model=OkOut)
def replace(card_id: str, body: ReplaceIn, db: DbDep, user: UserDep):
    c = _get_card(db, user, card_id)
    c.status = "terminated"
    c.frozen = True
    c.label = f"{c.label} · replaced ({body.reason})"
    now = int(time.time() * 1000)
    nc = Card(
        id=rid("card"), user_id=user.id, label="Replacement card", kind="physical",
        last4=str(random.randint(1000, 9999)), expiry="09/29", cvv=str(random.randint(100, 999)),
        status="ordered", currency="USD",
        controls_json=json.dumps({"online": True, "atm": True, "contactless": True,
                                  "international": True, "monthly_limit": 500_000_00}),
        shipping_json=json.dumps({
            "courier": "GlobalPost Express", "eta": now + 5 * 24 * 3_600_000, "status": "ordered",
            "steps": [{"label": s, "state": "done" if s == "Ordered" else "queued",
                       **({"at": now} if s == "Ordered" else {})} for s in SHIPPING_STEPS],
        }),
    )
    db.add(nc)
    notify(db, user.id, "security", "Card terminated",
           f"Card terminated ({body.reason}). A replacement has been ordered and is on its way.", sensitive=True)
    db.commit()
    return OkOut()


# ---------------- spending simulations (§27–29) ----------------

def _pick_funding(db: DbDep, user_id: str, merchant_ccy: str, needed_merchant_minor: int) -> tuple[Account, int, float | None]:
    """Choose funding account; returns (account, debit_minor, fx_rate|None)."""
    order = [merchant_ccy, "USD", "EUR", "NGN"]
    for ccy in order:
        a = db.query(Account).filter(Account.user_id == user_id, Account.currency == ccy, Account.status == "active").first()
        if a is None:
            continue
        if ccy == merchant_ccy:
            if a.available >= needed_merchant_minor:
                return a, needed_merchant_minor, None
        else:
            rate = live_rate(ccy, merchant_ccy) * (1 - FEES["card_fx_pct"])
            debit = convert_minor(needed_merchant_minor, 1 / rate, merchant_ccy, ccy)
            if a.available >= debit:
                return a, debit, rate
    raise HTTPException(400, "Insufficient available funds — card authorization declined.")


def _card_purchase(db: DbDep, user: UserDep, card: Card, merchant: dict, amount: int) -> Transaction:
    if card.frozen or card.status != "active":
        raise HTTPException(409, "Frozen or not-yet-active cards can't authorize.")
    acct, debit, rate = _pick_funding(db, user.id, merchant["currency"], amount)
    if not debit_available(db, user.id, acct.currency, debit):
        raise HTTPException(400, "Insufficient available funds — card authorization declined.")
    now = int(time.time() * 1000)
    outcome_kind, resolve_in = _outcome(False)
    has_fx = acct.currency != merchant["currency"]
    txn = Transaction(
        id=rid("txn"), user_id=user.id, idempotency_key=f"card:{now}:{uuid.uuid4().hex[:4]}",
        type="card", status="processing", direction="out",
        amount=amount, currency=merchant["currency"], fee=0,
        counterparty=merchant["name"], counterparty_detail=merchant["category"],
        reference=f"CD-{uuid.uuid4().hex[:6].upper()}",
        card_id=card.id, category=merchant["category"], funding_currency=acct.currency,
        fx_from=acct.currency if has_fx else None,
        fx_to=merchant["currency"] if has_fx else None,
        fx_rate=rate if has_fx else None,
        fx_source_amount=debit if has_fx else None,
        fx_dest_amount=amount if has_fx else None,
        created_at=now, resolve_at=now + resolve_in, planned_outcome=outcome_kind,
        timeline=json.dumps(timeline_for("card", now)),
    )
    db.add(txn)
    post(db, txn.id, [
        Entry(f"user:{user.id}:{acct.currency}", acct.currency, -debit),
        Entry("house:settlement", acct.currency, debit),
    ])
    bump_limit(db, user.id, "card", usd_equiv(debit, acct.currency))
    trace(db, user.id, "Risk", f"Card auth •••• {card.last4} at {merchant['name']}", txn_id=txn.id)
    trace(db, user.id, "Ledger", f"Hold placed on {acct.currency} balance", txn_id=txn.id)
    if has_fx and rate:
        trace(db, user.id, "FX", f"Cross-border spend {acct.currency}→{merchant['currency']} @ {rate:.4f}", txn_id=txn.id)
    return txn


@router.post("/cards/{card_id}/purchase-sim", response_model=TxnOut)
def purchase_sim(card_id: str, db: DbDep, user: UserDep):
    card = _get_card(db, user, card_id)
    m = random.choice(DEMO_MERCHANTS)
    amount = random.randint(2_000, 42_000)
    with user_money_lock(user.id):
        txn = _card_purchase(db, user, card, m, amount)
        db.commit()
        db.refresh(txn)
    return TxnOut.from_model(txn)


@router.post("/cards/{card_id}/hold-sim", response_model=TxnOut)
def hold_sim(card_id: str, db: DbDep, user: UserDep):
    """§28: hotel authorization hold — $300 held, final capture $260, $40 released."""
    card = _get_card(db, user, card_id)
    with user_money_lock(user.id):
        if not hold_funds(db, user.id, "USD", 30_000):
            raise HTTPException(400, "Insufficient available funds for the hold simulation.")
        now = int(time.time() * 1000)
    txn = Transaction(
        id=rid("txn"), user_id=user.id, idempotency_key=f"hold:{now}:{uuid.uuid4().hex[:4]}",
        type="card", status="held", direction="out",
        amount=30_000, currency="USD", fee=0,
        counterparty="Aurora Hotels", counterparty_detail="Authorization hold · 5 nights",
        reference=f"HD-{uuid.uuid4().hex[:6].upper()}",
        card_id=card.id, category="Travel", funding_currency="USD",
        created_at=now, resolve_at=now + 7_000, planned_outcome="completed",
        note="hold_scenario",
        timeline=json.dumps([
            {"label": "Authorized", "state": "done", "at": now},
            {"label": "$300.00 held", "state": "done", "at": now},
            {"label": "Final capture", "state": "active"},
            {"label": "Remaining released", "state": "queued"},
        ]),
    )
    db.add(txn)
    post(db, txn.id, [
        Entry(f"user:{user.id}:USD", "USD", -30_000),
        Entry("house:hold", "USD", 30_000),
    ])
    trace(db, user.id, "Ledger", "Authorization hold: $300.00 → Held", txn_id=txn.id, kind="hold")
    db.commit()
    db.refresh(txn)
    return TxnOut.from_model(txn)


@router.post("/transactions/{txn_id}/refund-sim", response_model=TxnOut)
def refund_sim(txn_id: str, db: DbDep, user: UserDep):
    orig = db.query(Transaction).filter(Transaction.id == txn_id, Transaction.user_id == user.id).first()
    if orig is None:
        raise HTTPException(404, "Transaction not found")
    if orig.status != "completed" or orig.direction != "out" or orig.type not in ("card", "merchant"):
        raise HTTPException(409, "Only completed card/merchant payments can be refunded in this demo")
    # §29: a transaction refunds exactly once — any dispute/merchant refund
    # shares this guard so total refunds can never exceed the original amount.
    already = db.query(Transaction).filter(
        Transaction.user_id == user.id,
        Transaction.type == "refund",
        Transaction.linked_txn_id == orig.id,
        Transaction.status != "failed",
    ).first()
    if already is not None:
        raise HTTPException(409, f"This transaction was already refunded ({already.reference}).")
    now = int(time.time() * 1000)
    ccy = orig.fx_from if orig.fx_from else orig.currency
    amount = orig.fx_source_amount if orig.fx_from else orig.amount
    acct = db.query(Account).filter(Account.user_id == user.id, Account.currency == ccy).first()
    if acct is None:
        raise HTTPException(404, "Funding account missing")
    refund = Transaction(
        id=rid("txn"), user_id=user.id, idempotency_key=f"refund:{now}:{uuid.uuid4().hex[:4]}",
        type="refund", status="completed", direction="in",
        amount=amount, currency=ccy, fee=0,
        counterparty=orig.counterparty, counterparty_detail="Refund to card",
        reference=f"RF-{uuid.uuid4().hex[:6].upper()}",
        card_id=orig.card_id, linked_txn_id=orig.id,
        created_at=now, completed_at=now, resolved=True,
        timeline=json.dumps([
            {"label": "Refund initiated by merchant", "state": "done", "at": now},
            {"label": "Credited to your balance", "state": "done", "at": now},
        ]),
    )
    db.add(refund)
    apply_delta(db, user.id, ccy, available=amount)
    post(db, refund.id, [
        Entry(f"user:{user.id}:{ccy}", ccy, amount),
        Entry("merchant:recv", ccy, -amount),
    ])
    notify(db, user.id, "money", "Refund received",
           f"{format_minor(amount, ccy)} {ccy} refunded by {orig.counterparty}.", txn_id=refund.id)
    db.commit()
    db.refresh(refund)
    return TxnOut.from_model(refund)


# ---------------- merchant (§32–35) ----------------

@router.get("/merchant/qr", response_model=MerchantsOut)
def qr_merchants():
    return MerchantsOut(merchants=[MerchantOut(index=i, name=m["name"], currency=m["currency"],
                                               preset_amount=m["preset_amount"])
                                    for i, m in enumerate(QR_MERCHANTS)])


@router.post("/merchant/qr/pay", response_model=TxnOut)
def qr_pay(body: dict, db: DbDep, user: UserDep):
    idx = int(body.get("merchant_index", 0))
    amount = int(body.get("amount", 0))
    funding = body.get("funding_currency", "USD")
    if idx < 0 or idx >= len(QR_MERCHANTS):
        raise HTTPException(404, "Merchant not found")
    m = QR_MERCHANTS[idx]
    if amount <= 0:
        raise HTTPException(400, "Amount must be positive")
    acct = db.query(Account).filter(Account.user_id == user.id, Account.currency == funding, Account.status == "active").first()
    if acct is None:
        raise HTTPException(404, "Funding account unavailable")
    now = int(time.time() * 1000)
    has_fx = funding != m["currency"]
    rate = live_rate(funding, m["currency"]) * (1 - FEES["card_fx_pct"]) if has_fx else None
    debit = convert_minor(amount, 1 / rate, m["currency"], funding) if has_fx else amount
    if not debit_available(db, user.id, funding, debit):
        raise HTTPException(400, "Insufficient available funds")
    txn = Transaction(
        id=rid("txn"), user_id=user.id, idempotency_key=f"qr:{now}:{uuid.uuid4().hex[:4]}",
        type="merchant", status="processing", direction="out",
        amount=amount, currency=m["currency"], fee=0,
        counterparty=m["name"], counterparty_detail="QR payment",
        reference=f"QR-{uuid.uuid4().hex[:6].upper()}",
        funding_currency=funding,
        fx_from=funding if has_fx else None, fx_to=m["currency"] if has_fx else None,
        fx_rate=rate, fx_source_amount=debit if has_fx else None, fx_dest_amount=amount if has_fx else None,
        created_at=now, resolve_at=now + 2_400, planned_outcome="completed",
        timeline=json.dumps(timeline_for("merchant", now)),
    )
    db.add(txn)
    post(db, txn.id, [
        Entry(f"user:{user.id}:{funding}", funding, -debit),
        Entry("house:settlement", funding, debit),
    ])
    trace(db, user.id, "Routing", f"QR payment to {m['name']}", txn_id=txn.id)
    trace(db, user.id, "Money Engine", f"Debit {funding} balance", txn_id=txn.id)
    db.commit()
    db.refresh(txn)
    return TxnOut.from_model(txn)


@router.get("/merchant/links", response_model=LinksOut)
def links():
    return LinksOut(links=[{"index": i, "name": l["name"], "currency": l["currency"], "amount": l["amount"]}
                           for i, l in enumerate(PAY_LINKS)])


@router.post("/merchant/link/pay", response_model=TxnOut)
def link_pay(body: dict, db: DbDep, user: UserDep):
    idx = int(body.get("link_index", 0))
    funding = body.get("funding_currency", "USD")
    if idx < 0 or idx >= len(PAY_LINKS):
        raise HTTPException(404, "Link not found")
    l = PAY_LINKS[idx]
    acct = db.query(Account).filter(Account.user_id == user.id, Account.currency == funding, Account.status == "active").first()
    if acct is None:
        raise HTTPException(404, "Funding account unavailable")
    now = int(time.time() * 1000)
    has_fx = funding != l["currency"]
    rate = live_rate(funding, l["currency"]) * (1 - FEES["card_fx_pct"]) if has_fx else None
    debit = convert_minor(l["amount"], 1 / rate, l["currency"], funding) if has_fx else l["amount"]
    if not debit_available(db, user.id, funding, debit):
        raise HTTPException(400, "Insufficient available funds")
    txn = Transaction(
        id=rid("txn"), user_id=user.id, idempotency_key=f"link:{now}:{uuid.uuid4().hex[:4]}",
        type="merchant", status="processing", direction="out",
        amount=l["amount"], currency=l["currency"], fee=0,
        counterparty=l["name"], counterparty_detail="Payment link",
        reference=f"PL-{uuid.uuid4().hex[:6].upper()}",
        funding_currency=funding,
        fx_from=funding if has_fx else None, fx_to=l["currency"] if has_fx else None,
        fx_rate=rate, fx_source_amount=debit if has_fx else None, fx_dest_amount=l["amount"] if has_fx else None,
        created_at=now, resolve_at=now + 2_400, planned_outcome="completed",
        timeline=json.dumps(timeline_for("merchant", now)),
    )
    db.add(txn)
    post(db, txn.id, [
        Entry(f"user:{user.id}:{funding}", funding, -debit),
        Entry("house:settlement", funding, debit),
    ])
    trace(db, user.id, "Routing", f"Payment link charge to {l['name']}", txn_id=txn.id)
    db.commit()
    db.refresh(txn)
    return TxnOut.from_model(txn)
