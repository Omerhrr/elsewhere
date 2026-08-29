"""Notifications + engine trace helpers.

Financial notifications are lock-screen-safe (§38): no full account
numbers, no sensitive amounts unless the user is already authenticated.
"""
from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from .models import EngineTrace, Notification


def notify(
    db: Session,
    user_id: str,
    category: str,
    title: str,
    body: str,
    txn_id: str | None = None,
    sensitive: bool = False,
) -> Notification:
    n = Notification(
        id=f"ntf_{uuid.uuid4().hex[:12]}",
        user_id=user_id,
        category=category,
        title=title,
        body=body,
        txn_id=txn_id,
        sensitive=sensitive,
    )
    db.add(n)
    return n


def trace(
    db: Session,
    user_id: str | None,
    stage: str,
    detail: str,
    txn_id: str | None = None,
    kind: str = "info",
) -> None:
    db.add(
        EngineTrace(
            id=f"trace_{uuid.uuid4().hex[:12]}",
            user_id=user_id,
            stage=stage,
            detail=detail,
            txn_id=txn_id,
            kind=kind,
        )
    )
