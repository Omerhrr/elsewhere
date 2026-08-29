"""Elsewhere API — FastAPI application entrypoint.

Run:  uvicorn app.main:app --host 0.0.0.0 --port 8000  (from backend/)
"""
from __future__ import annotations

import asyncio
import contextlib
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import Base, engine
from .routers import accounts, auth, cards, comms, demo, disputes, lp, me, ops, payments
from .seed import seed_pools
from .simulator import run_sweep

app = FastAPI(title=settings.APP_NAME, version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*", "Idempotency-Key", "Authorization", "Content-Type"],
)


@app.on_event("startup")
def on_startup() -> None:
    os.makedirs(os.path.join(os.path.dirname(os.path.dirname(__file__)), "data"), exist_ok=True)
    Base.metadata.create_all(bind=engine)
    from .database import SessionLocal

    db = SessionLocal()
    try:
        seed_pools(db)
    finally:
        db.close()

    async def sweep_loop() -> None:
        import traceback

        while True:
            await asyncio.sleep(1)
            try:
                run_sweep()
            except Exception:  # noqa: BLE001
                traceback.print_exc()

    app.state.sweep_task = asyncio.create_task(sweep_loop())


@app.on_event("shutdown")
async def on_shutdown() -> None:
    task = getattr(app.state, "sweep_task", None)
    if task:
        task.cancel()


@app.get("/health")
def health():
    return {"ok": True, "service": settings.APP_NAME}


app.include_router(auth.router, prefix="/api")
app.include_router(me.router, prefix="/api")
app.include_router(accounts.router, prefix="/api")
app.include_router(payments.router, prefix="/api")
app.include_router(cards.router, prefix="/api")
app.include_router(disputes.router, prefix="/api")
app.include_router(comms.router, prefix="/api")
app.include_router(lp.router, prefix="/api")
app.include_router(ops.router, prefix="/api")
app.include_router(demo.router, prefix="/api")
