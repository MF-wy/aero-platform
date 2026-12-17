from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.db import USE_POSTGRES, get_db_connection, init_database
from app.routers import auth, inquiries, products

ROOT_DIR = Path(__file__).resolve().parents[2]
FRONTEND_DIR = ROOT_DIR / "frontend"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if USE_POSTGRES:
        try:
            init_database()
        except Exception as exc:
            print(f"[WARN] Startup DB init deferred: {exc}")
    else:
        init_database()
    yield


app = FastAPI(
    title="Aero 整合產品平台 API",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(products.router)
app.include_router(inquiries.router)
app.include_router(auth.router)


@app.get("/api/health")
def health():
    if not USE_POSTGRES:
        return {
            "status": "ok",
            "database_mode": "memory_fallback",
        }
    try:
        with get_db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1")
                cur.fetchone()
        return {
            "status": "ok",
            "database_mode": "postgresql",
        }
    except Exception as exc:
        return JSONResponse(
            status_code=503,
            content={
                "status": "error",
                "database_mode": "postgresql_error",
                "detail": str(exc),
            },
        )


def _spa_index():
    return FileResponse(FRONTEND_DIR / "index.html")


if FRONTEND_DIR.exists():
    @app.get("/")
    def root():
        return _spa_index()

    @app.get("/products")
    @app.get("/inquiry")
    @app.get("/inquiry.html")
    @app.get("/admin")
    @app.get("/admin.html")
    def spa_routes():
        return _spa_index()

    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
