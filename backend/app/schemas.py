"""Pydantic schemas — the Mobile ↔ Backend contract (Master Plan §96)."""
from __future__ import annotations

import json
from typing import Any, Literal

from pydantic import BaseModel, Field


# ---------- auth ----------

class RegisterIn(BaseModel):
    email: str
    password: str
    first_name: str
    last_name: str
    country: str = "NG"
    flag: str = "🇳🇬"
    with_demo_funds: bool = False


class LoginIn(BaseModel):
    email: str
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


# ---------- profile / me ----------

class ProfileOut(BaseModel):
    first_name: str
    last_name: str
    email: str
    phone: str
    country: str
    flag: str
    verification: str
    kyc_tier: int
    lp_onboarded: bool
    incident_mode: bool
    restricted_mode: bool


class SecurityOut(BaseModel):
    passcode_set: bool
    biometrics: bool


class LimitOut(BaseModel):
    id: str
    kind: str
    label: str
    used: int
    cap: int
    currency: str
    resets: str


class MeOut(BaseModel):
    profile: ProfileOut
    security: SecurityOut
    limits: list[LimitOut]
    home_state: Literal["new_user", "normal", "restricted", "incident", "zero_balance"]
    unread_notifications: int


class SubmitVerificationOut(BaseModel):
    verification: str


# ---------- accounts ----------

class AccountOut(BaseModel):
    id: str
    currency: str
    available: int
    held: int
    pending: int
    status: str


class AccountsOut(BaseModel):
    accounts: list[AccountOut]


# ---------- transactions ----------

class TimelineStepOut(BaseModel):
    label: str
    state: Literal["done", "active", "queued", "failed"]
    at: int | None = None
    note: str | None = None


class FxOut(BaseModel):
    from_currency: str
    to_currency: str
    rate: float
    source_amount: int
    dest_amount: int


class TxnOut(BaseModel):
    id: str
    type: str
    status: str
    direction: str
    amount: int
    currency: str
    fee: int
    counterparty: str
    counterparty_detail: str | None = None
    reference: str
    note: str | None = None
    fx: FxOut | None = None
    funding_currency: str | None = None
    card_id: str | None = None
    category: str | None = None
    linked_txn_id: str | None = None
    failure_reason: str | None = None
    created_at: int
    completed_at: int | None = None
    is_seed: bool = False
    timeline: list[TimelineStepOut] = []

    @staticmethod
    def from_model(t) -> "TxnOut":  # noqa: ANN001
        fx = None
        if t.fx_from and t.fx_to:
            fx = FxOut(
                from_currency=t.fx_from,
                to_currency=t.fx_to,
                rate=t.fx_rate or 1.0,
                source_amount=t.fx_source_amount or 0,
                dest_amount=t.fx_dest_amount or 0,
            )
        return TxnOut(
            id=t.id,
            type=t.type,
            status=t.status,
            direction=t.direction,
            amount=t.amount,
            currency=t.currency,
            fee=t.fee,
            counterparty=t.counterparty,
            counterparty_detail=t.counterparty_detail,
            reference=t.reference,
            note=t.note,
            fx=fx,
            funding_currency=t.funding_currency,
            card_id=t.card_id,
            category=t.category,
            linked_txn_id=t.linked_txn_id,
            failure_reason=t.failure_reason,
            created_at=t.created_at,
            completed_at=t.completed_at,
            is_seed=bool(t.is_seed),
            timeline=json.loads(t.timeline),
        )


class TxnListOut(BaseModel):
    transactions: list[TxnOut]


class SendPlanIn(BaseModel):
    recipient_id: str
    src: str
    dst: str
    amount: int = Field(gt=0, description="minor units in src currency")


class QuoteOut(BaseModel):
    id: str
    src: str
    dst: str
    rate: float
    source_amount: int
    dest_amount: int
    fee: int
    created_at: int
    expires_at: int


class ExecuteSendIn(BaseModel):
    quote_id: str
    recipient_id: str
    note: str | None = None


class ConvertIn(BaseModel):
    src: str
    dst: str
    amount: int = Field(gt=0)


class ExecuteConvertIn(BaseModel):
    quote_id: str


class DepositIn(BaseModel):
    currency: str
    amount: int = Field(gt=0)
    method: Literal["bank", "card", "local"]


class WithdrawIn(BaseModel):
    currency: str
    amount: int = Field(gt=0)


class IncomingIn(BaseModel):
    currency: str
    amount: int = Field(gt=0)
    from_name: str | None = None


class PaymentRequestIn(BaseModel):
    name: str
    currency: str
    amount: int = Field(gt=0)


# ---------- recipients ----------

class RecipientOut(BaseModel):
    id: str
    name: str
    kind: str
    currency: str
    detail: str
    last4: str
    bank: str | None = None
    verified: bool
    avatar_hue: int


class RecipientListOut(BaseModel):
    recipients: list[RecipientOut]


class RecipientIn(BaseModel):
    name: str
    kind: Literal["elsewhere", "bank", "mobile_money"]
    currency: str
    detail: str
    last4: str
    bank: str | None = None


# ---------- cards ----------

class CardControls(BaseModel):
    online: bool = True
    atm: bool = True
    contactless: bool = True
    international: bool = True
    monthly_limit: int = 500_000_00


class ShippingOut(BaseModel):
    courier: str
    eta: int
    status: str | None = None
    steps: list[TimelineStepOut] = []


class CardOut(BaseModel):
    id: str
    label: str
    kind: str
    last4: str
    expiry: str
    cvv: str
    status: str
    currency: str
    frozen: bool
    wallet_added: bool
    created_at: int
    controls: CardControls
    shipping: ShippingOut | None = None

    @staticmethod
    def from_model(c) -> "CardOut":  # noqa: ANN001
        shipping = None
        if c.shipping_json:
            s = json.loads(c.shipping_json)
            shipping = ShippingOut(
                courier=s.get("courier", ""),
                eta=s.get("eta", 0),
                status=s.get("status"),
                steps=s.get("steps", []),
            )
        controls = CardControls(**json.loads(c.controls_json or "{}"))
        return CardOut(
            id=c.id, label=c.label, kind=c.kind, last4=c.last4, expiry=c.expiry, cvv=c.cvv,
            status=c.status, currency=c.currency, frozen=c.frozen, wallet_added=c.wallet_added,
            created_at=c.created_at, controls=controls, shipping=shipping,
        )


class CardListOut(BaseModel):
    cards: list[CardOut]


class PhysicalCardIn(BaseModel):
    label: str = "Elsewhere Card"


class ControlPatchIn(BaseModel):
    key: Literal["online", "atm", "contactless", "international", "monthly_limit"]
    value: bool | int


class ReplaceIn(BaseModel):
    reason: Literal["lost", "stolen", "damaged", "compromised", "expired"]


class DisputeIn(BaseModel):
    txn_id: str
    category: str
    description: str = ""


class RefundSimIn(BaseModel):
    txn_id: str


# ---------- merchant ----------

class MerchantOut(BaseModel):
    index: int
    name: str
    currency: str
    preset_amount: int


class MerchantsOut(BaseModel):
    merchants: list[MerchantOut]


class QRPayIn(BaseModel):
    merchant_index: int
    amount: int = Field(gt=0)
    funding_currency: str


class PayLinkIn(BaseModel):
    link_index: int
    funding_currency: str


class LinkOut(BaseModel):
    index: int
    name: str
    currency: str
    amount: int


class LinksOut(BaseModel):
    links: list[LinkOut]


# ---------- LP ----------

class PoolOut(BaseModel):
    id: str
    currency: str
    name: str
    utilization: float
    tvl: int
    indicative_yield: float
    status: str
    genesis_share: float


class PoolsOut(BaseModel):
    pools: list[PoolOut]


class LPPositionOut(BaseModel):
    id: str
    pool_id: str
    currency: str
    principal: int
    earned: int
    unrealized: int
    status: str
    created_at: int


class LPPositionsOut(BaseModel):
    positions: list[LPPositionOut]


class LPTransactionOut(BaseModel):
    id: str
    position_id: str
    type: str
    amount: int
    status: str
    created_at: int
    note: str | None = None


class LPTransactionsOut(BaseModel):
    transactions: list[LPTransactionOut]


class LPDepositIn(BaseModel):
    pool_id: str
    amount: int = Field(gt=0)


class LPWithdrawIn(BaseModel):
    position_id: str
    amount: int = Field(gt=0)


# ---------- notifications / devices / support ----------

class NotificationOut(BaseModel):
    id: str
    category: str
    title: str
    body: str
    created_at: int
    read: bool
    txn_id: str | None = None


class NotificationListOut(BaseModel):
    notifications: list[NotificationOut]
    unread: int


class ReadIn(BaseModel):
    id: str | None = None


class NotifPrefIn(BaseModel):
    category: str
    push: bool | None = None
    email: bool | None = None
    sms: bool | None = None


class NotifPrefsOut(BaseModel):
    prefs: dict[str, dict[str, bool]]


class DeviceOut(BaseModel):
    id: str
    name: str
    platform: str
    last_active: int
    location: str
    trusted: bool
    current: bool


class DevicesOut(BaseModel):
    devices: list[DeviceOut]


class CaseUpdateOut(BaseModel):
    at: int
    text: str
    by: str = "Elsewhere"


class CaseOut(BaseModel):
    id: str
    subject: str
    category: str
    status: str
    created_at: int
    txn_id: str | None = None
    updates: list[CaseUpdateOut] = []


class CaseListOut(BaseModel):
    cases: list[CaseOut]


class CaseIn(BaseModel):
    subject: str
    category: str
    txn_id: str | None = None


# ---------- demo / trace ----------

class TraceOut(BaseModel):
    id: str
    stage: str
    detail: str
    txn_id: str | None = None
    kind: str
    at: int


class TraceListOut(BaseModel):
    trace: list[TraceOut]


class OkOut(BaseModel):
    ok: bool = True


class RatesOut(BaseModel):
    rates: list[dict[str, Any]]
