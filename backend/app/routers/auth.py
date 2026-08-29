"""Auth: register + login. Registration opens accounts, limits, devices,
recipients and (optionally) demo funds."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, HTTPException
from sqlalchemy.exc import IntegrityError

from ..auth import create_token, hash_password, verify_password, DbDep
from ..models import User
from ..schemas import LoginIn, OkOut, RegisterIn, TokenOut
from ..seed import open_accounts, rid, seed_demo_funds

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenOut)
def register(body: RegisterIn, db: DbDep):
    if db.query(User).filter(User.email == body.email.lower()).first():
        raise HTTPException(409, "An account with this email already exists")
    user = User(
        id=rid("usr"),
        email=body.email.lower(),
        pw_hash=hash_password(body.password),
        first_name=body.first_name.strip(),
        last_name=body.last_name.strip(),
        country=body.country,
        flag=body.flag,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as e:
        db.rollback()
        raise HTTPException(409, "An account with this email already exists") from e
    open_accounts(db, user)
    if body.with_demo_funds:
        seed_demo_funds(db, user)
    return TokenOut(access_token=create_token(user.id))


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: DbDep):
    user = db.query(User).filter(User.email == body.email.lower()).first()
    if user is None or not verify_password(body.password, user.pw_hash):
        raise HTTPException(401, "Email or password is incorrect")
    return TokenOut(access_token=create_token(user.id))


@router.post("/logout", response_model=OkOut)
def logout():
    # JWTs are stateless; the client discards the token.
    return OkOut()
