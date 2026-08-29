"""Notifications, preferences, support cases (§38, §45–47, §77–78)."""
from __future__ import annotations

import json
import time
import uuid

from fastapi import APIRouter, HTTPException

from ..auth import DbDep, UserDep
from ..models import Notification, SupportCase, Transaction
from ..notify import trace
from ..schemas import (
    CaseIn,
    CaseListOut,
    CaseOut,
    NotificationListOut,
    NotificationOut,
    NotifPrefsOut,
    OkOut,
    ReadIn,
)
from ..simulator import rid

router = APIRouter(tags=["comms"])


@router.get("/notifications", response_model=NotificationListOut)
def notifications(db: DbDep, user: UserDep):
    rows = db.query(Notification).filter(Notification.user_id == user.id).order_by(
        Notification.created_at.desc()).limit(80).all()
    unread = sum(1 for n in rows if not n.read)
    return NotificationListOut(notifications=[NotificationOut(
        id=n.id, category=n.category, title=n.title, body=n.body,
        created_at=n.created_at, read=n.read, txn_id=n.txn_id,
    ) for n in rows], unread=unread)


@router.post("/notifications/read", response_model=OkOut)
def mark_read(body: ReadIn, db: DbDep, user: UserDep):
    query = db.query(Notification).filter(Notification.user_id == user.id)
    if body.id:
        query = query.filter(Notification.id == body.id)
    for n in query.all():
        n.read = True
    db.commit()
    return OkOut()


@router.get("/notification-prefs", response_model=NotifPrefsOut)
def get_prefs(db: DbDep, user: UserDep):
    return NotifPrefsOut(prefs=json.loads(user.notif_prefs_json or "{}"))


@router.patch("/notification-prefs", response_model=NotifPrefsOut)
def patch_prefs(body: dict, db: DbDep, user: UserDep):
    prefs = json.loads(user.notif_prefs_json or "{}")
    cat = body.get("category", "")
    if cat not in ("money", "security", "cards", "payments", "lp", "account", "system"):
        raise HTTPException(400, "Unknown category")
    entry = prefs.setdefault(cat, {"push": True, "email": False, "sms": False})
    for k in ("push", "email", "sms"):
        if k in body:
            entry[k] = bool(body[k])
    if cat == "security":
        # §78: security-critical notifications may not be fully disableable
        entry["push"] = True
    user.notif_prefs_json = json.dumps(prefs)
    db.commit()
    return NotifPrefsOut(prefs=prefs)


@router.get("/support/topics")
def support_topics():
    return {"topics": [
        {"topic": "A transaction looks wrong",
         "self": "Open the transaction in Activity, tap “Report a problem”. A dispute case is created with the transaction attached automatically.",
         "requires_txn": True},
        {"topic": "My transfer is taking long",
         "self": "Transfers showing “Processing” or “Pending” are with the payment partner. You don't need to retry — retrying can create a duplicate payment. We reconcile automatically.",
         "requires_txn": True},
        {"topic": "I can't access my account",
         "self": "Use “Forgot access” on the sign-in screen. Identity verification is required; some capabilities stay limited until risk checks clear.",
         "requires_txn": False},
        {"topic": "Verification needs information",
         "self": "Open Profile → Verification to see exactly what is needed. Most reviews complete within one business day.",
         "requires_txn": False},
        {"topic": "Card lost or compromised",
         "self": "Freeze the card immediately from the Cards tab, then request a replacement. Freezing blocks new authorizations instantly.",
         "requires_txn": False},
    ]}


@router.get("/support/cases", response_model=CaseListOut)
def cases(db: DbDep, user: UserDep):
    rows = db.query(SupportCase).filter(SupportCase.user_id == user.id).order_by(
        SupportCase.created_at.desc()).all()
    return CaseListOut(cases=[CaseOut(
        id=c.id, subject=c.subject, category=c.category, status=c.status,
        created_at=c.created_at, txn_id=c.txn_id, updates=json.loads(c.updates_json),
    ) for c in rows])


@router.post("/support/cases", response_model=CaseOut)
def open_case(body: CaseIn, db: DbDep, user: UserDep):
    now = int(time.time() * 1000)
    c = SupportCase(
        id=rid("case"), user_id=user.id, subject=body.subject, category=body.category,
        status="open", created_at=now, txn_id=body.txn_id,
        updates_json=json.dumps([{
            "at": now,
            "text": "Case created with the transaction attached automatically." if body.txn_id else "Case created.",
            "by": "Elsewhere",
        }]),
    )
    db.add(c)
    trace(db, user.id, "Support", f"Case {c.id[-6:].upper()} opened")
    db.commit()
    db.refresh(c)
    return CaseOut(id=c.id, subject=c.subject, category=c.category, status=c.status,
                   created_at=c.created_at, txn_id=c.txn_id, updates=json.loads(c.updates_json))
