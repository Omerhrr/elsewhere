"""Per-user serialization for money mutations (§88 boundary hardening).

The prototype runs SQLite, which cannot take row-level write locks. Two
concurrent debits for the same user could both pass the "sufficient funds"
check before either commits and double-spend the balance. Every endpoint
that debits or moves a user's money wraps its mutation section in
user_money_lock(user_id) so check-then-debit is atomic per user.

This is the prototype stand-in for SELECT ... FOR UPDATE on Postgres.
"""
from __future__ import annotations

import threading
from contextlib import contextmanager

_locks: dict[str, threading.Lock] = {}
_guard = threading.Lock()


@contextmanager
def user_money_lock(user_id: str):
    with _guard:
        lock = _locks.setdefault(user_id, threading.Lock())
    with lock:
        yield
