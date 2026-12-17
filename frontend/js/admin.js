function renderAdminView(container) {
  const user = getCurrentUser();

  // Bug #2 修復：管理後台權限驗證（必須以 admin 角色登入，禁止未登入或一般客戶直接操作）
  if (!user || user.role !== "admin" || !user.token) {
    const statusText = !user
      ? "您目前尚未登入系統。請先於右上角登入管理員帳號（例如：jack / aero123 或 merry / aero123）。"
      : `目前登入身分為「${escapeHtml(user.display_name)} (${escapeHtml(user.role)})」，僅限管理員（admin）操作後台。`;

    container.innerHTML = `
      <section class="box">
        <h2>管理後台存取受限</h2>
        <div class="notice-warn">${statusText}</div>
        <p class="muted">說明：登入管理員後，此頁面會自動解鎖商品定價調整、產品上下架切換與客戶詢價回覆功能。</p>
      </section>
    `;
    return;
  }

  container.innerHTML = `
    <section class="box">
      <h2>
        <span>商品定價與上下架管理</span>
        <span class="muted">操作管理員：${escapeHtml(user.display_name)}</span>
      </h2>
      <p class="muted">調整商品定價或切換上架狀態，儲存後立即同步至產品展示與詢價選單。</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>編號</th>
              <th>產品名稱</th>
              <th>分類</th>
              <th>目前狀態</th>
              <th>定價 (NT$)</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody id="admin-products-tbody">
            <tr><td colspan="6">載入中...</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="box">
      <h2>客戶詢價單管理與業務回覆</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>單號</th>
              <th>客戶 / 單位</th>
              <th>產品 / 數量</th>
              <th>預估總金額</th>
              <th>狀態</th>
              <th>回覆內容</th>
              <th>儲存</th>
            </tr>
          </thead>
          <tbody id="admin-inquiries-tbody">
            <tr><td colspan="7">載入中...</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  `;

  loadAdminProducts();
  loadAdminInquiries();
}

async function loadAdminProducts() {
  const tbody = document.getElementById("admin-products-tbody");
  if (!tbody) return;

  try {
    const res = await fetch(`${API_BASE}/api/products`);
    const products = await res.json();

    tbody.innerHTML = products
      .map(
        (p) => `
        <tr>
          <td>${escapeHtml(p.id)}</td>
          <td>${escapeHtml(p.name)}</td>
          <td>${escapeHtml(p.category)}</td>
          <td>${p.is_active ? '<span class="badge-on">上架中</span>' : '<span class="badge-off">已下架</span>'}</td>
          <td>
            <input type="number" id="price-${escapeHtml(p.id)}" value="${Number(p.price)}" min="0" style="width:105px; padding:4px 6px;" />
          </td>
          <td style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn-primary btn-sm" data-save-price="${escapeHtml(p.id)}">更新定價</button>
            <button type="button" class="btn-sm ${p.is_active ? "btn-danger" : "btn-accent"}" data-toggle-id="${escapeHtml(p.id)}" data-next-active="${!p.is_active}">
              ${p.is_active ? "設為下架" : "重新上架"}
            </button>
          </td>
        </tr>
      `
      )
      .join("");

    tbody.querySelectorAll("[data-save-price]").forEach((btn) => {
      btn.addEventListener("click", () => savePrice(btn.dataset.savePrice));
    });
    tbody.querySelectorAll("[data-toggle-id]").forEach((btn) => {
      btn.addEventListener("click", () => toggleActive(btn.dataset.toggleId, btn.dataset.nextActive === "true"));
    });
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" class="muted">載入產品失敗：${escapeHtml(err.message)}</td></tr>`;
  }
}

async function savePrice(productId) {
  const input = document.getElementById(`price-${productId}`);
  const price = Number(input ? input.value : 0);
  if (!Number.isFinite(price) || price < 0) {
    showToast("請輸入有效定價", "error");
    return;
  }

  const res = await fetch(`${API_BASE}/api/products/${encodeURIComponent(productId)}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify({ price: Math.floor(price) }),
  });
  if (res.ok) {
    showToast(`已更新 ${productId} 定價為 NT$ ${Math.floor(price).toLocaleString()}`, "success");
    loadAdminProducts();
  } else {
    const err = await res.json().catch(() => ({}));
    showToast(err.detail || "更新定價失敗", "error");
  }
}

async function toggleActive(productId, nextActive) {
  const res = await fetch(`${API_BASE}/api/products/${encodeURIComponent(productId)}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify({ is_active: nextActive }),
  });
  if (res.ok) {
    showToast(`已將 ${productId} 狀態改為：${nextActive ? "上架中" : "已下架"}`, "success");
    loadAdminProducts();
  } else {
    const err = await res.json().catch(() => ({}));
    showToast(err.detail || "切換上下架失敗", "error");
  }
}

async function loadAdminInquiries() {
  const tbody = document.getElementById("admin-inquiries-tbody");
  if (!tbody) return;

  try {
    const res = await fetch(`${API_BASE}/api/inquiries`);
    const rows = await res.json();

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="muted">目前沒有詢價單。</td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map(
        (r) => `
        <tr>
          <td>#${escapeHtml(r.id)}</td>
          <td>${escapeHtml(r.customer_name)}<br /><span class="muted">${escapeHtml(r.company)}</span><br /><span class="muted">${escapeHtml(r.email)}</span></td>
          <td>${escapeHtml(r.product_name)}<br />數量：${escapeHtml(r.quantity)}</td>
          <td>NT$ ${Number(r.estimated_total).toLocaleString()}</td>
          <td>
            <select id="status-${escapeHtml(r.id)}" style="padding:4px 6px;">
              <option value="待處理" ${r.status === "待處理" ? "selected" : ""}>待處理</option>
              <option value="報價中" ${r.status === "報價中" ? "selected" : ""}>報價中</option>
              <option value="已回覆" ${r.status === "已回覆" ? "selected" : ""}>已回覆</option>
              <option value="已結案" ${r.status === "已結案" ? "selected" : ""}>已結案</option>
            </select>
          </td>
          <td>
            <textarea id="reply-${escapeHtml(r.id)}" rows="2" style="width:220px; padding:4px 6px;">${escapeHtml(r.admin_reply || "")}</textarea>
          </td>
          <td>
            <button type="button" class="btn-primary btn-sm" data-reply-id="${escapeHtml(r.id)}">儲存回覆</button>
          </td>
        </tr>
      `
      )
      .join("");

    tbody.querySelectorAll("[data-reply-id]").forEach((btn) => {
      btn.addEventListener("click", () => saveInquiryReply(Number(btn.dataset.replyId)));
    });
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" class="muted">載入詢價單失敗：${escapeHtml(err.message)}</td></tr>`;
  }
}

async function saveInquiryReply(inquiryId) {
  const status = document.getElementById(`status-${inquiryId}`).value;
  const admin_reply = document.getElementById(`reply-${inquiryId}`).value.trim();

  const res = await fetch(`${API_BASE}/api/inquiries/${inquiryId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify({ status, admin_reply }),
  });
  if (res.ok) {
    showToast(`已更新詢價單 #${inquiryId}`, "success");
    loadAdminInquiries();
  } else {
    const err = await res.json().catch(() => ({}));
    showToast(err.detail || "更新詢價單失敗", "error");
  }
}
