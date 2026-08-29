"""Profile, verification, security/devices, limits (Master Plan §39–44)."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..auth import DbDep, UserDep
from ..models import Device, Limit, Transaction
from ..notify import trace
from ..schemas import (
    DeviceOut,
    DevicesOut,
    LimitOut,
    MeOut,
    OkOut,
    ProfileOut,
    SecurityOut,
    SubmitVerificationOut,
)

router = APIRouter(prefix="/me", tags=["me"])

DEFAULT_PREFS: dict[str, dict[str, bool]] = {
    "money": {"push": True, "email": True, "sms": False},
    "security": {"push": True, "email": True, "sms": True},
    "cards": {"push": True, "email": False, "sms": False},
    "payments": {"push": True, "email": False, "sms": False},
    "lp": {"push": True, "email": True, "sms": False},
    "account": {"push": True, "email": True, "sms": False},
    "system": {"push": True, "email": True, "sms": False},
}


def home_state(db: DbDep, user: UserDep) -> str:
    if user.restricted_mode:
        return "restricted"
    if user.incident_mode:
        return "incident"
    accounts = user.accounts
    has_funds = any((a.available + a.held + a.pending) > 0 for a in accounts if a.status == "active")
    if not has_funds:
        return "new_user"
    return "normal"


def unread_count(db: DbDep, user: UserDep) -> int:
    from ..models import Notification

    return db.query(Notification).filter(Notification.user_id == user.id, Notification.read == False).count()  # noqa: E712


@router.get("", response_model=MeOut)
def me(db: DbDep, user: UserDep):
    import json

    prefs = json.loads(user.notif_prefs_json or "{}")
    for k, v in DEFAULT_PREFS.items():
        prefs.setdefault(k, v)
    user.notif_prefs_json = json.dumps(prefs)
    db.commit()
    return MeOut(
        profile=ProfileOut(
            first_name=user.first_name,
            last_name=user.last_name,
            email=user.email,
            phone=user.phone,
            country=user.country,
            flag=user.flag,
            verification=user.verification,
            kyc_tier=user.kyc_tier,
            lp_onboarded=user.lp_onboarded,
            incident_mode=user.incident_mode,
            restricted_mode=user.restricted_mode,
        ),
        security=SecurityOut(passcode_set=user.passcode_set, biometrics=user.biometrics),
        limits=[LimitOut(
            id=l.id, kind=l.kind, label=l.label, used=l.used, cap=l.cap,
            currency=l.currency, resets=l.resets,
        ) for l in db.query(Limit).filter(Limit.user_id == user.id).all()],
        home_state=home_state(db, user),  # type: ignore[arg-type]
        unread_notifications=unread_count(db, user),  # type: ignore[arg-type]
    )


@router.post("/verification", response_model=SubmitVerificationOut)
def submit_verification(db: DbDep, user: UserDep):
    import time

    if user.verification == "verified":
        raise HTTPException(409, "Already verified")
    user.verification = "in_progress"
    user.verification_submitted_at = int(time.time() * 1000)
    trace(db, user.id, "Identity", "KYC documents submitted for review")
    from ..notify import notify

    notify(db, user.id, "account", "Verification in progress",
           "We're reviewing your documents. Most reviews complete within a few minutes.")
    db.commit()
    return SubmitVerificationOut(verification=user.verification)


@router.patch("/security", response_model=SecurityOut)
def patch_security(db: DbDep, user: UserDep, passcode_set: bool | None = None, biometrics: bool | None = None):
    if passcode_set is not None:
        user.passcode_set = passcode_set
        if passcode_set:
            trace(db, user.id, "Identity", "Passcode set · device binding registered", kind="ok")
    if biometrics is not None:
        user.biometrics = biometrics
    db.commit()
    return SecurityOut(passcode_set=user.passcode_set, biometrics=user.biometrics)


@router.get("/devices", response_model=DevicesOut)
def devices(db: DbDep, user: UserDep):
    rows = db.query(Device).filter(Device.user_id == user.id).order_by(Device.last_active.desc()).all()
    return DevicesOut(devices=[DeviceOut(
        id=d.id, name=d.name, platform=d.platform, last_active=d.last_active,
        location=d.location, trusted=d.trusted, current=d.current,
    ) for d in rows])


@router.delete("/devices/{device_id}", response_model=OkOut)
def revoke_device(device_id: str, db: DbDep, user: UserDep):
    d = db.query(Device).filter(Device.id == device_id, Device.user_id == user.id).first()
    if d is None:
        raise HTTPException(404, "Device not found")
    if d.current:
        raise HTTPException(409, "Cannot revoke the device you're using")
    db.delete(d)
    from ..notify import notify

    notify(db, user.id, "security", "Session revoked",
           "A signed-out device can no longer access your account.", sensitive=True)
    db.commit()
    return OkOut()


@router.get("/limits", response_model=list[LimitOut])
def limits(db: DbDep, user: UserDep):
    rows = db.query(Limit).filter(Limit.user_id == user.id).all()
    return [LimitOut(id=l.id, kind=l.kind, label=l.label, used=l.used, cap=l.cap,
                     currency=l.currency, resets=l.resets) for l in rows]


def bump_limit(db: DbDep, user_id: str, kind: str, usd_minor_delta: int) -> None:
    lim = db.query(Limit).filter(Limit.user_id == user_id, Limit.kind == kind).first()
    if lim:
        lim.used = max(0, lim.used + usd_minor_delta)


def check_limit(db: DbDep, user_id: str, kind: str, usd_minor_delta: int) -> None:
    """Raise 403 if taking `usd_minor_delta` more of `kind` would exceed the cap (§45)."""
    from fastapi import HTTPException

    lim = db.query(Limit).filter(Limit.user_id == user_id, Limit.kind == kind).first()
    if lim is not None and lim.used + usd_minor_delta > lim.cap:
        remaining = max(0, lim.cap - lim.used)
        from ..money import format_minor

        raise HTTPException(
            403,
            f"{lim.label} limit reached — {format_minor(remaining, lim.currency)} {lim.currency} "
            f"remaining ({lim.resets.lower()}).",
        )


def usd_equiv(minor: int, ccy: str) -> int:
    from ..money import convert_minor, live_rate

    if ccy == "USD":
        return minor
    return convert_minor(minor, live_rate(ccy, "USD"), ccy, "USD")
