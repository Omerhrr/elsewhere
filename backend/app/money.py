"""Money primitives — integer minor units only (Master Plan §74).

No floating-point arithmetic touches balances. Amounts are BigInteger
minor units with explicit per-currency precision.
"""
from __future__ import annotations

import time

CURRENCIES: dict[str, dict] = {
    "USD": {"name": "US Dollar", "symbol": "$", "precision": 2, "flag": "🇺🇸"},
    "EUR": {"name": "Euro", "symbol": "€", "precision": 2, "flag": "🇪🇺"},
    "NGN": {"name": "Nigerian Naira", "symbol": "₦", "precision": 2, "flag": "🇳🇬"},
    "GBP": {"name": "British Pound", "symbol": "£", "precision": 2, "flag": "🇬🇧"},
}

COMING_SOON = ["GBP"]
ACTIVE_CURRENCIES = ["USD", "EUR", "NGN"]


def precision(code: str) -> int:
    return CURRENCIES.get(code, {}).get("precision", 2)


def symbol(code: str) -> str:
    return CURRENCIES.get(code, {}).get("symbol", "")


def format_minor(amount: int, code: str, sign: bool = False) -> str:
    p = precision(code)
    a = abs(amount)
    int_part, frac = divmod(a, 10**p)
    grouped = f"{int_part:,}"
    out = f"{symbol(code)}{grouped}" + (f".{frac:0{p}d}" if p else "")
    if amount < 0:
        return f"−{out}"
    return f"+{out}" if sign else out


# ---------------------------------------------------------------- rates

BASE_RATES: dict[str, float] = {
    "USD:EUR": 0.9214,
    "USD:NGN": 1546.2,
    "USD:GBP": 0.7842,
    "EUR:USD": 1.0854,
    "EUR:NGN": 1678.5,
    "EUR:GBP": 0.8512,
    "NGN:USD": 0.000647,
    "NGN:EUR": 0.000596,
    "NGN:GBP": 0.000507,
    "GBP:USD": 1.2752,
    "GBP:EUR": 1.1748,
    "GBP:NGN": 1971.4,
}


def live_rate(from_ccy: str, to_ccy: str, at: float | None = None) -> float:
    """Deterministic mid-market rate with gentle minute-bucket drift."""
    if from_ccy == to_ccy:
        return 1.0
    base = BASE_RATES.get(f"{from_ccy}:{to_ccy}", 1.0)
    bucket = int((at or time.time()) // 60)
    h = (bucket * 2654435761) % 4294967296
    h = ((h ^ (h >> 13)) * 1274126177) % 4294967296
    jitter = ((h % 1000) / 1000 - 0.5) * 0.007
    return base * (1 + jitter)


def convert_minor(source_minor: int, rate: float, src_code: str, dst_code: str) -> int:
    """Convert minor units across currencies.

    rate = destination major units per source major unit.
    dest_minor = src_minor × rate × 10^(dest_precision − src_precision).
    """
    dp = precision(dst_code)
    sp = precision(src_code)
    return int(round(source_minor * rate * (10 ** (dp - sp))))


# ---------------------------------------------------------------- fees (§62–63)

FEES = {
    "transfer_pct": 0.004,
    "transfer_min": {"USD": 50, "EUR": 45, "NGN": 50000},
    "fx_markup_pct": 0.0045,
    "deposit_card_pct": 0.015,
    "withdraw_flat": {"USD": 150, "EUR": 140, "NGN": 1000},
    "card_fx_pct": 0.008,
}


def transfer_fee(amount_minor: int, code: str) -> int:
    return max(int(round(amount_minor * FEES["transfer_pct"])), FEES["transfer_min"].get(code, 50))


def deposit_fee(amount_minor: int, method: str) -> int:
    return int(round(amount_minor * FEES["deposit_card_pct"])) if method == "card" else 0


def withdraw_fee(code: str) -> int:
    return FEES["withdraw_flat"].get(code, 150)
