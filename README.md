# Aero 整合產品平台（SPA + FastAPI + Neon PostgreSQL）

整合 **Jack（產品展示）** 與 **Merry（客戶詢價 + 共用後台）** 的單頁式應用平台（Single Page Application），支援本機執行與 Vercel + Neon PostgreSQL 雲端部署。

## 技術架構
- **Frontend**: 原生 HTML / CSS / JavaScript + Fetch API（單一入口 `frontend/index.html`，無前端打包步驟）
- **Backend**: Python / FastAPI（`Router -> Service -> Repository` 分層架構）
- **Database**: PostgreSQL / Neon（使用 `psycopg` 讀取 `.env` 中的 `DATABASE_URL`，啟動自動建表並匯入初始資料）
- **Deployment**: Vercel（`vercel.json` + `api/index.py`）

## 本機啟動方式
```powershell
pip install -r requirements.txt
cd backend
uvicorn app.main:app --reload --port 8000
```
開啟瀏覽器前往：`http://127.0.0.1:8000/`

## 預設帳號
- `jack` / `aero123`（`admin`）
- `merry` / `aero123`（`admin`）
- `guest` / `guest123`（`customer`）

## 相關紀錄
- SPA 重構與兩個 Bug 修正細節請見 [BUGFIX_AND_SPA_RECORD.md](./BUGFIX_AND_SPA_RECORD.md)。
