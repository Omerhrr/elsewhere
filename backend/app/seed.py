"""Seed data: LP pools + demo funds for new accounts.

Demo funds are clearly labelled in the UI as prototype-only. Seeded
transactions are marked is_seed so the "first real send completes
cleanly" rule (§81) still applies to the user's first live action.
"""
from __future__ import annotations

import json
import random
import time
import uuid

from sqlalchemy.orm import Session

from .ledger import Entry, post
from .models import (
    Account,
    Device,
    Limit,
    LPPool,
    Notification,
    Recipient,
    Transaction,
    User,
)
from .notify import trace

DAY = 24 * 3_600_000

POOLS = [
    {"id": "pool_usd", "currency": "USD", "name": "USD Corridor Pool", "utilization": 0.61,
     "tvl": 4_820_000_00, "indicative_yield": 0.092, "status": "open", "genesis_share": 0.38},
    {"id": "pool_ngn", "currency": "NGN", "name": "NGN Corridor Pool", "utilization": 0.74,
     "tvl": 1_240_000_000_00, "indicative_yield": 0.141, "status": "open", "genesis_share": 0.22},
    {"id": "pool_eur", "currency": "EUR", "name": "EUR Corridor Pool", "utilization": 0.97,
     "tvl": 2_100_000_00, "indicative_yield": 0.071, "status": "at_capacity", "genesis_share": 0.44},
]

DEMO_RECIPIENTS = [
    {"name": "Amara Obi", "kind": "bank", "currency": "NGN", "bank": "GTBank", "last4": "8291",
     "detail": "NGN bank account •••• 8291"},
    {"name": "Daniel Reyes", "kind": "bank", "currency": "EUR", "bank": "Santander", "last4": "4402",
     "detail": "EUR bank account •••• 4402"},
    {"name": "Maya Chen", "kind": "elsewhere", "currency": "USD", "bank": "Elsewhere", "last4": "1188",
     "detail": "Elsewhere user · @mayachen"},
    {"name": "Tunde Bakare", "kind": "mobile_money", "currency": "NGN", "bank": "OPay", "last4": "6634",
     "detail": "Mobile money · +234 •• 882"},
]

DEFAULT_LIMITS = [
    {"kind": "daily_send", "label": "Daily sending", "used": 0, "cap": 1_000_000_00, "currency": "USD", "resets": "Resets 00:00 daily"},
    {"kind": "monthly", "label": "Monthly volume", "used": 0, "cap": 5_000_000_00, "currency": "USD", "resets": "Resets Sep 1"},
    {"kind": "card", "label": "Card spending", "used": 0, "cap": 500_000_00, "currency": "USD", "resets": "Resets monthly"},
    {"kind": "atm", "label": "ATM withdrawal", "used": 0, "cap": 100_000_00, "currency": "USD", "resets": "Resets daily"},
    {"kind": "conversion", "label": "Conversion", "used": 0, "cap": 2_000_000_00, "currency": "USD", "resets": "Resets daily"},
]


def rid(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


def seed_pools(db: Session) -> None:
    if db.query(LPPool).count() == 0:
        for p in POOLS:
            db.add(LPPool(**p))
        db.commit()


def open_accounts(db: Session, user: User) -> None:
    for ccy in ("USD", "EUR", "NGN"):
        db.add(Account(id=rid("acct"), user_id=user.id, currency=ccy, status="active"))
    db.add(Account(id=rid("acct"), user_id=user.id, currency="GBP", status="coming_soon"))
    for l in DEFAULT_LIMITS:
        db.add(Limit(id=rid("lim"), user_id=user.id, **l))
    db.add(Device(id=rid("dev"), user_id=user.id, name="iPhone 15 Pro", platform="iOS 18.5",
                  location="Lagos, NG", trusted=True, current=True))
    db.add(Device(id=rid("dev"), user_id=user.id, name="Windows PC", platform="Edge · Windows 11",
                  location="Lagos, NG", trusted=True, current=False))
    now = int(time.time() * 1000)
    for r in DEMO_RECIPIENTS:
        db.add(Recipient(id=rid("rcp"), user_id=user.id, name=r["name"], kind=r["kind"],
                         currency=r["currency"], detail=r["detail"], last4=r["last4"],
                         bank=r["bank"], verified=True, avatar_hue=random.randint(0, 359),
                         created_at=now - random.randint(2, 5) * DAY))
    db.add(Notification(id=rid("ntf"), user_id=user.id, category="account",
                        title="Welcome to Elsewhere",
                        body="Your multi-currency account is ready. Verify your identity to unlock all limits."))
    trace(db, user.id, "Identity", f"Account created for {user.first_name}", kind="ok")
    trace(db, user.id, "Ledger", "Currency accounts opened: USD, EUR, NGN")
    trace(db, user.id, "Routing", f"Country capabilities applied: {user.country}")
    db.commit()


def seed_demo_funds(db: Session, user: User) -> None:
    if user.demo_funded:
        return
    now = int(time.time() * 1000)

    def hist(days_ago: float, **partial) -> Transaction:
        at = now - int(days_ago * DAY)
        t = Transaction(
            id=rid("txn"), user_id=user.id, idempotency_key=rid("seed"),
            status="completed", direction=partial.pop("direction"),
            fee=partial.pop("fee", 0),
            reference=f"EW-{uuid.uuid4().hex[:6].upper()}",
            created_at=at, completed_at=at, resolved=True,
            timeline=json.dumps([{"label": "Completed", "state": "done", "at": at}]),
            is_seed=True,
            **partial,
        )
        db.add(t)
        return t

    # --- deposits ---
    # Deposit sizes reconcile exactly to the balances below: the USD send is
    # USD-funded (its NGN leg never touches the user's NGN account), so the
    # NGN deposit nets out only the NGN card spend (§88: ledger == projection).
    for days, ccy, amt, src in [
        (12, "USD", 820_000, "Bank transfer · Chase •••• 2210"),
        (10, "NGN", 496_510_000, "Bank transfer · GTBank •••• 8843"),
        (9, "EUR", 120_000, "Bank transfer · Revolut •••• 5517"),
    ]:
        t = hist(days, type="deposit", amount=amt, currency=ccy, counterparty=src, direction="in")
        post(db, t.id, [Entry(f"user:{user.id}:{ccy}", ccy, amt), Entry("partner:funding", ccy, -amt)])

    # --- convert $1,200.00 → €1,104.96 @ 0.9208 (fee $4.80) ---
    fx = hist(7, type="convert", amount=110_496, currency="EUR", counterparty="USD → EUR", direction="in",
              fx_from="USD", fx_to="EUR", fx_rate=0.9208, fx_source_amount=120_000, fx_dest_amount=110_496, fee=480)
    post(db, fx.id, [
        Entry(f"user:{user.id}:USD", "USD", -120_480), Entry("house:fx", "USD", 120_480),
        Entry("house:fx", "EUR", -110_496), Entry(f"user:{user.id}:EUR", "EUR", 110_496),
    ])

    # --- send $1,000.00 → ₦1,545,100.00 @ 1545.1 (fee $4.00) ---
    send = hist(6, type="send", amount=154_510_000, currency="NGN", counterparty="Amara Obi",
                counterparty_detail="NGN bank account •••• 8291", direction="out",
                fx_from="USD", fx_to="NGN", fx_rate=1545.1, fx_source_amount=100_000, fx_dest_amount=154_510_000, fee=400)
    post(db, send.id, [
        Entry(f"user:{user.id}:USD", "USD", -100_400), Entry("house:fx", "USD", 100_400),
        Entry("house:fx", "NGN", -154_510_000), Entry("partner:out", "NGN", 154_510_000),
    ])

    # --- card spend ---
    c1 = hist(4, type="card", amount=4_280, currency="USD", counterparty="Breeze Mart",
              counterparty_detail="Groceries", direction="out", category="Groceries")
    post(db, c1.id, [Entry(f"user:{user.id}:USD", "USD", -4_280), Entry("merchant:recv", "USD", 4_280)])

    c2 = hist(2, type="card", amount=490_000, currency="NGN", counterparty="Lagos Coffee Co.",
              counterparty_detail="Cafés", direction="out", category="Cafés")
    post(db, c2.id, [Entry(f"user:{user.id}:NGN", "NGN", -490_000), Entry("merchant:recv", "NGN", 490_000)])

    # --- incoming Elsewhere payment ---
    recv = hist(1, type="receive", amount=25_000, currency="USD", counterparty="Maya Chen",
                counterparty_detail="Elsewhere user", direction="in")
    post(db, recv.id, [Entry(f"user:{user.id}:USD", "USD", 25_000), Entry("partner:in", "USD", -25_000)])

    balances = {"USD": 619_840, "EUR": 230_496, "NGN": 496_020_000}
    for ccy, amt in balances.items():
        acct = db.query(Account).filter(Account.user_id == user.id, Account.currency == ccy).first()
        if acct:
            acct.available = amt

    user.demo_funded = True
    lim = db.query(Limit).filter(Limit.user_id == user.id, Limit.kind == "daily_send").first()
    if lim:
        lim.used = 100_000
    trace(db, user.id, "Ledger", "Historical demo entries posted across 3 accounts", kind="info")
    db.commit()
