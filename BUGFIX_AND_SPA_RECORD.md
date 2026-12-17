# Aero 產品展示與詢價整合平台 — SPA 重構與 Bug 修正紀錄

## 一、MPA 改為 SPA 架構重構紀錄

### 1. 重構前後對照
| 項目 | 原本 MPA 架構 | 重構後 SPA 架構 |
| :--- | :--- | :--- |
| HTML 進入點 | `index.html`、`inquiry.html`、`admin.html`（三頁各自獨立） | 單一主頁面 `frontend/index.html`（App Shell） |
| 頁面切換 | 整頁重新載入（跨頁狀態遺失） | `frontend/js/router.js` 透過 Hash/Path SPA Router 即時切換 `<main id="app-view">` |
| Header / Nav / User Panel | 三頁各自寫死不同顏色與導覽標籤（藍/綠/灰） | 共用單一 App Shell（品牌 Header、共用導覽列、共用 `#user-panel`、統一主題 CSS） |
| 跨頁資料同步 | `draftItems` 僅存於 `index.html` 記憶體，切換即清空 | `aero_draft_items` 持久化於 `localStorage`，導覽列顯示即時角標，詢價頁提供一鍵帶入 |
| 登入 / 登出體驗 | 每次登入/登出呼叫 `window.location.reload()` | 無重載即時更新 Header 與當前頁面權限視圖 |

### 2. Jack 與 Merry 功能整合
- **Jack（產品展示 `#/products`）**：產品 WebP 圖片、規格、分類篩選、關鍵字搜尋（支援 Enter 鍵與重設）、詢價暫存清單（增減、清空、一鍵帶入詢價單）。
- **Merry（客戶詢價 `#/inquiry`）**：客戶基本資料、上架商品下拉選單、採購數量即時含運試算（固定運費 NT$ 150）、暫存清單快速帶入、詢價單狀態追蹤與業務回覆檢視。
- **共用後台（`#/admin`）**：僅限 `admin` 角色（Jack / Merry）登入後操作商品定價調整、上架/下架切換、以及客戶詢價單狀態與回覆更新。

---

## 二、Bug 排查與修正紀錄

### Bug #1：登入 API 欄位名稱不符導致 HTTP 422 錯誤
- **問題位置**：`frontend/js/common.js` 原第 38 行。
- **現象與根因**：
  - 前端登入呼叫 `POST /api/auth/login` 時送出 `{ account: username, password }`。
  - 後端 Pydantic 模型 `LoginRequest`（`backend/app/models.py`）定義欄位為 `username` 與 `password`，導致每次登入皆回傳 `422 Unprocessable Entity`（`Field required: body.username`），且前端未於 UI 顯示錯誤提示。
- **修正方式**：
  1. 將前端請求改為 `JSON.stringify({ username, password })`。
  2. 新增登入錯誤訊息顯示區塊（`#login-error`）與 Toast 提示，登入成功後即時更新 SPA 狀態不重整頁面。

### Bug #2：後台權限未受控管與詢價資料/狀態驗證缺失
- **問題位置**：`frontend/js/admin.js`、`backend/app/routers/products.py`、`backend/app/routers/inquiries.py`、`backend/app/services/inquiry_service.py`、`frontend/js/inquiry.js`。
- **現象與根因**：
  1. **後台權限繞過**：原 `admin.html` / `admin.js` 及後端 `PATCH /api/products/{id}`、`PATCH /api/inquiries/{id}` 皆無登入與角色驗證，任何未登入訪客或 `customer` 角色（`guest`）皆可直接竄改定價、下架商品與回覆詢價單。
  2. **已下架商品仍可送出詢價且總額僅信任前端**：實測對已設為 `is_active: false` 的產品送出 `POST /api/inquiries` 仍回傳 `201 Created`；且後端未重算金額直接寫入前端傳入的 `estimated_total`；另外前端 `inquiry.js` 在數量為 `0` 時因 `Number(qtyInput.value || 1)` 誤顯示為 1 件金額。
- **修正方式**：
  1. **前後端角色權限控管**：`POST /api/auth/login` 簽發 HMAC-SHA256 Token；後端 `PATCH /api/products/{id}` 與 `PATCH /api/inquiries/{id}` 透過 `require_admin` 驗證 `role === "admin"`；前端 `#/admin` 視圖檢查管理員權限並提示未授權使用者登入。
  2. **詢價完整性防呆**：後端 `inquiry_service.create_inquiry` 驗證產品必須為上架中（`is_active == True`），並於後端重算 `price * quantity + 150`；前端修正數量驗證與試算邏輯。
