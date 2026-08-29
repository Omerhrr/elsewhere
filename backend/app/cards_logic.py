"""Physical card shipment progression (Master Plan §23: Ordered → … → Delivered)."""
from __future__ import annotations

import json

from sqlalchemy.orm import Session

from .models import Card

# stage → ms after order
STAGES: list[tuple[str, int]] = [
    ("ordered", 0),
    ("prepared", 8_000),
    ("shipped", 16_000),
    ("out_for_delivery", 24_000),
    ("delivered", 32_000),
]

LABEL_TO_STATUS = {
    "Ordered": "ordered",
    "Prepared": "prepared",
    "Shipped": "shipped",
    "Out for delivery": "out_for_delivery",
    "Delivered": "delivered",
}


def advance_shipping(db: Session, now: int) -> None:
    cards = db.query(Card).filter(
        Card.kind == "physical",
        Card.status.in_(["ordered", "prepared", "shipped", "out_for_delivery"]),
    ).all()
    for c in cards:
        elapsed = now - c.created_at
        new_status = c.status
        for status, threshold in STAGES:
            if elapsed >= threshold:
                new_status = status
        if new_status == c.status:
            continue
        c.status = new_status
        if c.shipping_json:
            shipping = json.loads(c.shipping_json)
            steps = shipping.get("steps", [])
            for s in steps:
                status_of_label = LABEL_TO_STATUS.get(s["label"])
                if status_of_label is None:
                    continue  # "Activated" stays queued until the user activates
                threshold = next(t for st, t in STAGES if st == status_of_label)
                if elapsed >= threshold:
                    s["state"] = "done"
                    s["at"] = c.created_at + threshold
            shipping["status"] = new_status
            c.shipping_json = json.dumps(shipping)
