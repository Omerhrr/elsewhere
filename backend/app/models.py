"""SQLAlchemy models — Elsewhere domain (Master Plan §96 contract).

Ledger rule (§88.1): every balance movement is expressed as balanced
double-entry LedgerEntry rows posted by the Money Engine. Transaction rows
are immutable once terminal; corrections are new Transactions (§88.11/12).
"""
from __future__ import annotations

import time

from sqlalchemy import BigInteger, Boolean, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def now_ms() -> int:
    return int(time.time() * 1000)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    pw_hash: Mapped[str] = mapped_column(String(255))
    first_name: Mapped[str] = mapped_column(String(80))
    last_name: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str] = mapped_column(String(40), default="+234 ••• ••• 412")
    country: Mapped[str] = mapped_column(String(2), default="NG")
    flag: Mapped[str] = mapped_column(String(8), default="🇳🇬")
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)

    verification: Mapped[str] = mapped_column(String(20), default="not_started")  # §43 states
    kyc_tier: Mapped[int] = mapped_column(Integer, default=0)
    verification_submitted_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    passcode_set: Mapped[bool] = mapped_column(Boolean, default=False)
    biometrics: Mapped[bool] = mapped_column(Boolean, default=False)

    lp_onboarded: Mapped[bool] = mapped_column(Boolean, default=False)
    incident_mode: Mapped[bool] = mapped_column(Boolean, default=False)
    restricted_mode: Mapped[bool] = mapped_column(Boolean, default=False)
    demo_funded: Mapped[bool] = mapped_column(Boolean, default=False)
    notif_prefs_json: Mapped[str] = mapped_column(Text, default="{}")

    accounts: Mapped[list["Account"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    transactions: Mapped[list["Transaction"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    currency: Mapped[str] = mapped_column(String(3))
    available: Mapped[int] = mapped_column(BigInteger, default=0)
    held: Mapped[int] = mapped_column(BigInteger, default=0)
    pending: Mapped[int] = mapped_column(BigInteger, default=0)
    status: Mapped[str] = mapped_column(String(20), default="active")  # active | coming_soon

    user: Mapped[User] = relationship(back_populates="accounts")

    __table_args__ = (UniqueConstraint("user_id", "currency", name="uq_user_currency"),)


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    idempotency_key: Mapped[str] = mapped_column(String(120), index=True)

    type: Mapped[str] = mapped_column(String(20))  # send|receive|convert|card|deposit|withdraw|refund|merchant|lp
    status: Mapped[str] = mapped_column(String(20), default="processing")  # §2.4 honest states
    direction: Mapped[str] = mapped_column(String(4))  # in | out

    amount: Mapped[int] = mapped_column(BigInteger)  # minor units, in `currency`
    currency: Mapped[str] = mapped_column(String(3))
    fee: Mapped[int] = mapped_column(BigInteger, default=0)

    counterparty: Mapped[str] = mapped_column(String(120))
    counterparty_detail: Mapped[str | None] = mapped_column(String(160), nullable=True)
    reference: Mapped[str] = mapped_column(String(40))
    note: Mapped[str | None] = mapped_column(Text, nullable=True)

    fx_from: Mapped[str | None] = mapped_column(String(3), nullable=True)
    fx_to: Mapped[str | None] = mapped_column(String(3), nullable=True)
    fx_rate: Mapped[float | None] = mapped_column(Float, nullable=True)
    fx_source_amount: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    fx_dest_amount: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    funding_currency: Mapped[str | None] = mapped_column(String(3), nullable=True)

    card_id: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    category: Mapped[str | None] = mapped_column(String(60), nullable=True)
    linked_txn_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, index=True)
    completed_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)

    # prototype scheduler: deadline-based reconciliation sweep
    resolve_at: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    planned_outcome: Mapped[str | None] = mapped_column(String(20), nullable=True)
    resolved: Mapped[bool] = mapped_column(Boolean, default=False)
    is_seed: Mapped[bool] = mapped_column(Boolean, default=False)

    timeline: Mapped[str] = mapped_column(Text, default="[]")  # JSON

    user: Mapped[User] = relationship(back_populates="transactions")

    __table_args__ = (UniqueConstraint("user_id", "idempotency_key", name="uq_user_idem"),)


class Quote(Base):
    __tablename__ = "quotes"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    src: Mapped[str] = mapped_column(String(3))
    dst: Mapped[str] = mapped_column(String(3))
    rate: Mapped[float] = mapped_column(Float)
    source_amount: Mapped[int] = mapped_column(BigInteger)
    dest_amount: Mapped[int] = mapped_column(BigInteger)
    fee: Mapped[int] = mapped_column(BigInteger)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)
    expires_at: Mapped[int] = mapped_column(BigInteger, index=True)
    consumed: Mapped[bool] = mapped_column(Boolean, default=False)
    purpose: Mapped[str] = mapped_column(String(10), default="convert")  # convert | send


class Recipient(Base):
    __tablename__ = "recipients"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    kind: Mapped[str] = mapped_column(String(20))  # elsewhere|bank|mobile_money
    currency: Mapped[str] = mapped_column(String(3))
    detail: Mapped[str] = mapped_column(String(160))
    last4: Mapped[str] = mapped_column(String(4))
    bank: Mapped[str | None] = mapped_column(String(80), nullable=True)
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    avatar_hue: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)


class Card(Base):
    __tablename__ = "cards"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    label: Mapped[str] = mapped_column(String(80))
    kind: Mapped[str] = mapped_column(String(10))  # virtual | physical
    last4: Mapped[str] = mapped_column(String(4))
    expiry: Mapped[str] = mapped_column(String(5))
    cvv: Mapped[str] = mapped_column(String(3))
    status: Mapped[str] = mapped_column(String(20), default="active")  # ordered→…→active|frozen|terminated
    currency: Mapped[str] = mapped_column(String(3), default="USD")
    frozen: Mapped[bool] = mapped_column(Boolean, default=False)
    wallet_added: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)
    controls_json: Mapped[str] = mapped_column(Text, default="{}")
    shipping_json: Mapped[str | None] = mapped_column(Text, nullable=True)


class Dispute(Base):
    __tablename__ = "disputes"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    txn_id: Mapped[str] = mapped_column(String(40))
    category: Mapped[str] = mapped_column(String(60))
    description: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="open")
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)
    updates_json: Mapped[str] = mapped_column(Text, default="[]")


class LPPool(Base):
    __tablename__ = "lp_pools"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    currency: Mapped[str] = mapped_column(String(3))
    name: Mapped[str] = mapped_column(String(80))
    utilization: Mapped[float] = mapped_column(Float, default=0.5)
    tvl: Mapped[int] = mapped_column(BigInteger, default=0)
    indicative_yield: Mapped[float] = mapped_column(Float, default=0.08)
    status: Mapped[str] = mapped_column(String(20), default="open")  # open|at_capacity|unavailable
    genesis_share: Mapped[float] = mapped_column(Float, default=0.3)


class LPPosition(Base):
    __tablename__ = "lp_positions"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    pool_id: Mapped[str] = mapped_column(ForeignKey("lp_pools.id"))
    currency: Mapped[str] = mapped_column(String(3))
    principal: Mapped[int] = mapped_column(BigInteger, default=0)
    earned: Mapped[int] = mapped_column(BigInteger, default=0)
    unrealized: Mapped[int] = mapped_column(BigInteger, default=0)
    status: Mapped[str] = mapped_column(String(20), default="active")
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)
    last_accrual_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)


class LPTransaction(Base):
    __tablename__ = "lp_transactions"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    position_id: Mapped[str] = mapped_column(String(40), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    type: Mapped[str] = mapped_column(String(20))  # deposit|withdraw_request|withdraw_executed|earning
    amount: Mapped[int] = mapped_column(BigInteger)
    status: Mapped[str] = mapped_column(String(20), default="completed")
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    eta: Mapped[int | None] = mapped_column(BigInteger, nullable=True)


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    category: Mapped[str] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(120))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, index=True)
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    txn_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    sensitive: Mapped[bool] = mapped_column(Boolean, default=False)


class Device(Base):
    __tablename__ = "devices"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    platform: Mapped[str] = mapped_column(String(80))
    last_active: Mapped[int] = mapped_column(BigInteger, default=now_ms)
    location: Mapped[str] = mapped_column(String(80), default="Lagos, NG")
    trusted: Mapped[bool] = mapped_column(Boolean, default=True)
    current: Mapped[bool] = mapped_column(Boolean, default=False)


class SupportCase(Base):
    __tablename__ = "support_cases"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    subject: Mapped[str] = mapped_column(String(160))
    category: Mapped[str] = mapped_column(String(40))
    status: Mapped[str] = mapped_column(String(20), default="open")  # open|investigating|resolved
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)
    txn_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    updates_json: Mapped[str] = mapped_column(Text, default="[]")


class Limit(Base):
    __tablename__ = "limits"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    kind: Mapped[str] = mapped_column(String(30))
    label: Mapped[str] = mapped_column(String(60))
    used: Mapped[int] = mapped_column(BigInteger, default=0)
    cap: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3), default="USD")
    resets: Mapped[str] = mapped_column(String(60), default="Resets daily")

    __table_args__ = (UniqueConstraint("user_id", "kind", name="uq_user_limit"),)


class LedgerEntry(Base):
    """Double-entry line. For every transaction, entries balance to zero
    per currency — validated in ledger.post()."""

    __tablename__ = "ledger_entries"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    txn_id: Mapped[str] = mapped_column(String(40), index=True)
    account: Mapped[str] = mapped_column(String(80))  # e.g. user:<uid>:USD, house:fx, pool:pool_usd, partner:payout
    currency: Mapped[str] = mapped_column(String(3))
    amount: Mapped[int] = mapped_column(BigInteger)  # signed minor units
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)


class EngineTrace(Base):
    """Machine-underneath trace (§98) — surfaced in the desktop panel."""

    __tablename__ = "engine_traces"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[str | None] = mapped_column(String(40), index=True, nullable=True)
    stage: Mapped[str] = mapped_column(String(40))
    detail: Mapped[str] = mapped_column(Text)
    txn_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    kind: Mapped[str] = mapped_column(String(10), default="info")  # info|ok|warn|hold
    at: Mapped[int] = mapped_column(BigInteger, default=now_ms)


class IdempotencyRecord(Base):
    """Generic idempotency store for non-transaction operations."""

    __tablename__ = "idempotency_records"

    key: Mapped[str] = mapped_column(String(120), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(40), index=True)
    response_json: Mapped[str] = mapped_column(Text, default="{}")
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)
