"""Demo/prototype utilities: engine trace, rates, incident & restricted modes.

These endpoints power the desktop "machine underneath" panel (§98) and the
Home-screen state demos (§79). They exist so the prototype can demonstrate
honest states on demand — they are not part of the production contract.
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..auth import DbDep, UserDep
from ..fx import rate_snapshot
from ..models import EngineTrace
from ..notify import notify, trace
from ..schemas import OkOut, RatesOut, TraceListOut, TraceOut

router = APIRouter(prefix="/demo", tags=["demo"])


@router.get("/trace", response_model=TraceListOut)
def engine_trace(db: DbDep, user: UserDep, limit: int = 40):
    rows = (
        db.query(EngineTrace)
        .filter((EngineTrace.user_id == user.id) | (EngineTrace.user_id.is_(None)))
        .order_by(EngineTrace.at.desc())
        .limit(min(limit, 60))
        .all()
    )
    return TraceListOut(trace=[TraceOut(
        id=t.id, stage=t.stage, detail=t.detail, txn_id=t.txn_id, kind=t.kind, at=t.at,
    ) for t in rows])


@router.get("/rates", response_model=RatesOut)
def rates():
    return RatesOut(rates=rate_snapshot())


@router.post("/incident", response_model=OkOut)
def incident(on: bool, db: DbDep, user: UserDep):
    user.incident_mode = on
    if on:
        notify(db, user.id, "system", "Some transfers may be delayed",
               "A partner rail is slower than usual. Your money is safe — statuses update automatically.")
    trace(db, user.id, "System", f"Incident mode {'enabled' if on else 'cleared'}", kind="warn" if on else "ok")
    db.commit()
    return OkOut()


@router.post("/restricted", response_model=OkOut)
def restricted(on: bool, db: DbDep, user: UserDep):
    user.restricted_mode = on
    if on:
        notify(db, user.id, "account", "Account review in progress",
               "Some features are temporarily unavailable while we review your account.")
    trace(db, user.id, "Compliance", f"Restrictions {'applied' if on else 'lifted'}", kind="warn" if on else "ok")
    db.commit()
    return OkOut()


@router.post("/age-quote", response_model=OkOut)
def age_quote(quote_id: str, seconds: int, db: DbDep, user: UserDep):
    """Prototype-only: age a quote's clock so expiry (§11) can be tested
    without waiting 60 wall-clock seconds. Disabled outside the sandbox."""
    from ..config import settings

    if settings.ENV != "prototype":
        raise HTTPException(404, "Not available")
    from ..models import Quote

    q = db.query(Quote).filter(Quote.id == quote_id, Quote.user_id == user.id).first()
    if q is None:
        raise HTTPException(404, "Quote not found")
    q.expires_at -= max(0, seconds) * 1000
    db.commit()
    return OkOut()
