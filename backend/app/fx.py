"""FX engine: quotes with explicit expiry (Master Plan §11, §88.8)."""
from __future__ import annotations

import time
import uuid

from sqlalchemy.orm import Session

from .config import settings
from .money import FEES, convert_minor, live_rate, precision, transfer_fee
from .models import Quote


class ExpiredQuote(Exception):
    pass


class ConsumedQuote(Exception):
    pass


def create_quote(
    db: Session,
    user_id: str,
    src: str,
    dst: str,
    source_amount: int,
    purpose: str = "convert",
) -> Quote:
    rate = live_rate(src, dst) * (1 - FEES["fx_markup_pct"])
    dest_amount = convert_minor(source_amount, rate, src, dst)
    fee = transfer_fee(source_amount, src)
    now = int(time.time() * 1000)
    q = Quote(
        id=f"qte_{uuid.uuid4().hex[:12]}",
        user_id=user_id,
        src=src,
        dst=dst,
        rate=rate,
        source_amount=source_amount,
        dest_amount=dest_amount,
        fee=fee,
        created_at=now,
        expires_at=now + settings.QUOTE_TTL_SECONDS * 1000,
        purpose=purpose,
    )
    db.add(q)
    db.commit()
    db.refresh(q)
    return q


def get_live_quote(db: Session, user_id: str, quote_id: str) -> Quote:
    q = db.query(Quote).filter(Quote.id == quote_id, Quote.user_id == user_id).first()
    if q is None:
        raise LookupError("quote_not_found")
    if q.consumed:
        raise ConsumedQuote("quote_already_used")
    if time.time() * 1000 >= q.expires_at:
        raise ExpiredQuote("quote_expired")
    return q


def rate_snapshot() -> list[dict]:
    now = time.time()
    codes = ["USD", "EUR", "NGN"]
    out = []
    for a in codes:
        for b in codes:
            if a != b:
                out.append({"pair": f"{a}/{b}", "rate": live_rate(a, b, now)})
    return out
