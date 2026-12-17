const API_BASE = "";
const SHIPPING_FEE = 150;
const USER_STORAGE_KEY = "aero_user";
const DRAFT_STORAGE_KEY = "aero_draft_items";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3200);
}

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_STORAGE_KEY) || "null");
  } catch {
    return null;
  }
}

function getAuthHeaders() {
  const user = getCurrentUser();
  if (user && user.token) {
    return { Authorization: `Bearer ${user.token}` };
  }
  return {};
}

function getDraftItems() {
  try {
    const parsed = JSON.parse(localStorage.getItem(DRAFT_STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveDraftItems(items) {
  localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(items));
  updateDraftBadge();
}

function addToDraft(product) {
  const items = getDraftItems();
  const existing = items.find((item) => item.id === product.id);
  if (existing) {
    existing.quantity += 1;
  } else {
    items.push({
      id: product.id,
      name: product.name,
      price: Number(product.price),
      quantity: 1,
    });
  }
  saveDraftItems(items);
  showToast(`已將「${product.name}」加入詢價暫存清單`, "success");
}

function removeDraftItem(index) {
  const items = getDraftItems();
  items.splice(index, 1);
  saveDraftItems(items);
}

function clearDraftItems() {
  saveDraftItems([]);
}

function updateDraftBadge() {
  const badge = document.getElementById("nav-draft-badge");
  if (!badge) return;
  const totalCount = getDraftItems().reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
  if (totalCount > 0) {
    badge.textContent = String(totalCount);
    badge.hidden = false;
  } else {
    badge.hidden = true;
  }
}

function renderUserPanel(onAuthChange) {
  const container = document.getElementById("user-panel");
  if (!container) return;

  const user = getCurrentUser();
  if (user) {
    container.innerHTML = `
      <span class="user-chip">登入中：<strong>${escapeHtml(user.display_name)}</strong> (${escapeHtml(user.role)})</span>
      <button type="button" id="btn-logout">登出</button>
    `;
    document.getElementById("btn-logout").addEventListener("click", () => {
      localStorage.removeItem(USER_STORAGE_KEY);
      renderUserPanel(onAuthChange);
      showToast("已登出系統");
      if (typeof onAuthChange === "function") onAuthChange();
    });
    return;
  }

  container.innerHTML = `
    <input type="text" id="login-user" placeholder="帳號" value="jack" aria-label="帳號" />
    <input type="password" id="login-pass" placeholder="密碼" value="aero123" aria-label="密碼" />
    <button type="button" id="btn-login" class="btn-primary">登入</button>
    <div id="login-error" class="login-error" hidden></div>
  `;

  const doLogin = async () => {
    const username = document.getElementById("login-user").value.trim();
    const password = document.getElementById("login-pass").value;
    const errEl = document.getElementById("login-error");
    errEl.hidden = true;

    try {
      // Bug #1 修復：改用後端 LoginRequest 要求的 username 欄位名稱（原誤寫為 account 導致 422）
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const msg = typeof errData.detail === "string" ? errData.detail : `登入失敗 (${res.status})`;
        errEl.textContent = msg;
        errEl.hidden = false;
        showToast(msg, "error");
        return;
      }
      const userData = await res.json();
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(userData));
      renderUserPanel(onAuthChange);
      showToast(`歡迎回來，${userData.display_name}`, "success");
      if (typeof onAuthChange === "function") onAuthChange();
    } catch (err) {
      errEl.textContent = `連線失敗：${err.message}`;
      errEl.hidden = false;
      showToast(`登入連線失敗：${err.message}`, "error");
    }
  };

  document.getElementById("btn-login").addEventListener("click", doLogin);
  document.getElementById("login-pass").addEventListener("keydown", (e) => {
    if (e.key === "Enter") doLogin();
  });
}

async function checkHealthStatus() {
  const badge = document.getElementById("db-health-badge");
  if (!badge) return;
  try {
    const res = await fetch(`${API_BASE}/api/health`);
    const data = await res.json();
    if (res.ok && data.database_mode === "postgresql") {
      badge.textContent = "資料庫：PostgreSQL (已連線)";
      badge.className = "health-badge pg";
    } else if (res.ok) {
      badge.textContent = `資料庫：${data.database_mode || "memory_fallback"}`;
      badge.className = "health-badge mem";
    } else {
      badge.textContent = `資料庫異常：${data.database_mode || res.status}`;
      badge.className = "health-badge";
    }
  } catch {
    badge.textContent = "API 狀態：離線";
    badge.className = "health-badge";
  }
}
