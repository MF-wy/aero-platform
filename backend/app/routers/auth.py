import base64
import hashlib
import hmac
import json
import os
import time
from typing import Optional
from fastapi import APIRouter, Header, HTTPException
from app.models import LoginRequest, UserOut
from app.repositories import user_repo

router = APIRouter(prefix="/api/auth", tags=["auth"])

AUTH_SECRET = os.getenv("AUTH_SECRET", "aero-platform-secret-key-2026").encode("utf-8")


def create_auth_token(user: dict) -> str:
    payload = {
        "username": user["username"],
        "display_name": user["display_name"],
        "role": user["role"],
        "exp": int(time.time()) + 86400 * 7,
    }
    body = base64.urlsafe_b64encode(json.dumps(payload, ensure_ascii=False).encode("utf-8")).decode("ascii")
    sig = hmac.new(AUTH_SECRET, body.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{body}.{sig}"


def verify_auth_token(token: str) -> Optional[dict]:
    try:
        body, sig = token.split(".", 1)
        expected = hmac.new(AUTH_SECRET, body.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        payload = json.loads(base64.urlsafe_b64decode(body.encode("ascii")).decode("utf-8"))
        if payload.get("exp", 0) < time.time():
            return None
        return payload
    except Exception:
        return None


def require_admin(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="請先以管理員帳號登入後台")
    token = authorization.split(" ", 1)[1].strip()
    user = verify_auth_token(token)
    if not user:
        raise HTTPException(status_code=401, detail="登入憑證無效或已過期，請重新登入")
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="權限不足，僅限管理員操作")
    return user


@router.post("/login", response_model=UserOut)
def login(payload: LoginRequest):
    user = user_repo.find_user(payload.username.strip(), payload.password)
    if not user:
        raise HTTPException(status_code=401, detail="帳號或密碼錯誤")
    return {
        **user,
        "token": create_auth_token(user),
    }
