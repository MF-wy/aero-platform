let inquiryProductList = [];

function renderInquiryView(container, queryParams = new URLSearchParams()) {
  const user = getCurrentUser();
  const draftItems = getDraftItems();

  container.innerHTML = `
    <section class="box">
      <h2>
        <span>產品詢價單與數量試算（Merry 客戶詢價）</span>
        <span class="muted">選取產品與數量後即時計算含運預估總額</span>
      </h2>

      <div id="draft-quick-container"></div>

      <form id="inquiry-form">
        <div class="form-grid">
          <div class="form-group">
            <label for="customer-name">聯絡人姓名</label>
            <input type="text" id="customer-name" required placeholder="例如：王大明" value="${user && user.role === "customer" ? escapeHtml(user.display_name) : ""}" />
          </div>
          <div class="form-group">
            <label for="company">公司 / 學校單位</label>
            <input type="text" id="company" required placeholder="例如：暨大資工系" />
          </div>
          <div class="form-group">
            <label for="email">聯絡 Email</label>
            <input type="email" id="email" required placeholder="name@example.com" />
          </div>
          <div class="form-group">
            <label for="product-select">詢價產品（僅顯示上架中商品）</label>
            <select id="product-select" required></select>
          </div>
          <div class="form-group">
            <label for="quantity">採購數量</label>
            <input type="number" id="quantity" min="1" value="${escapeHtml(queryParams.get("qty") || "2")}" required />
          </div>
        </div>

        <div class="estimate-box">
          <div>單價：<span id="unit-price">NT$ 0</span></div>
          <div>固定物流處理費：NT$ ${SHIPPING_FEE}</div>
          <div style="margin-top:4px; font-size:16px;">
            <strong>預估總金額（含運）：<span id="estimated-total" style="color:#b91c1c;">NT$ 0</span></strong>
          </div>
        </div>

        <div class="form-group">
          <label for="notes">備註需求</label>
          <textarea id="notes" rows="3" placeholder="例如：交期需求、開立統編..."></textarea>
        </div>

        <button type="submit" class="btn-primary">送出詢價單</button>
        <span id="form-message" style="margin-left:10px; font-size:14px;"></span>
      </form>
    </section>

    <section class="box">
      <h2>
        <span>詢價單狀態追蹤與業務回覆</span>
        <button type="button" id="btn-refresh-inquiries" class="btn-sm">重新整理</button>
      </h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>單號</th>
              <th>客戶 / 單位</th>
              <th>產品</th>
              <th>數量</th>
              <th>預估總金額</th>
              <th>狀態</th>
              <th>業務回覆</th>
              <th>建立時間</th>
            </tr>
          </thead>
          <tbody id="inquiry-tbody">
            <tr><td colspan="8">載入中...</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  `;

  renderDraftQuickBar(draftItems);

  document.getElementById("product-select").addEventListener("change", updateEstimate);
  document.getElementById("quantity").addEventListener("input", updateEstimate);
  document.getElementById("inquiry-form").addEventListener("submit", handleInquirySubmit);
  document.getElementById("btn-refresh-inquiries").addEventListener("click", loadInquiries);

  loadProductOptions(queryParams.get("product"));
  loadInquiries();
}

function renderDraftQuickBar(draftItems) {
  const host = document.getElementById("draft-quick-container");
  if (!host) return;
  if (!draftItems.length) {
    host.innerHTML = "";
    return;
  }

  host.innerHTML = `
    <div class="draft-quick-bar">
      <strong>暫存清單快速帶入：</strong>
      ${draftItems
        .map(
          (item) => `
          <button type="button" class="btn-sm" data-quick-product="${escapeHtml(item.id)}" data-quick-qty="${Number(item.quantity) || 1}">
            ${escapeHtml(item.name)} × ${Number(item.quantity) || 1}
          </button>
        `
        )
        .join("")}
    </div>
  `;

  host.querySelectorAll("[data-quick-product]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const select = document.getElementById("product-select");
      const qtyInput = document.getElementById("quantity");
      const pid = btn.dataset.quickProduct;
      if (select && inquiryProductList.some((p) => p.id === pid)) {
        select.value = pid;
        if (qtyInput) qtyInput.value = btn.dataset.quickQty || "1";
        updateEstimate();
        showToast("已帶入暫存產品至詢價表單");
      } else {
        showToast("此產品目前已下架或不存在", "error");
      }
    });
  });
}

async function loadProductOptions(preselectedId) {
  const select = document.getElementById("product-select");
  if (!select) return;

  try {
    const res = await fetch(`${API_BASE}/api/products?active_only=true`);
    inquiryProductList = await res.json();

    if (!inquiryProductList.length) {
      select.innerHTML = '<option value="">目前無上架產品</option>';
      updateEstimate();
      return;
    }

    select.innerHTML = inquiryProductList
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.id)} - ${escapeHtml(p.name)} (NT$ ${Number(p.price).toLocaleString()})</option>`)
      .join("");

    if (preselectedId && inquiryProductList.some((p) => p.id === preselectedId)) {
      select.value = preselectedId;
    }

    updateEstimate();
  } catch (err) {
    select.innerHTML = '<option value="">載入產品失敗</option>';
    showToast(`無法載入產品選項：${err.message}`, "error");
  }
}

function updateEstimate() {
  const select = document.getElementById("product-select");
  const qtyInput = document.getElementById("quantity");
  const unitEl = document.getElementById("unit-price");
  const totalEl = document.getElementById("estimated-total");
  if (!select || !qtyInput || !unitEl || !totalEl) return;

  const selected = inquiryProductList.find((p) => p.id === select.value);
  if (!selected) {
    unitEl.textContent = "NT$ 0";
    totalEl.textContent = "NT$ 0";
    totalEl.dataset.rawTotal = "0";
    return;
  }

  const unitPrice = Number(selected.price);
  const rawQty = Number(qtyInput.value);
  const qty = Number.isFinite(rawQty) && rawQty >= 1 ? Math.floor(rawQty) : 0;
  const total = qty > 0 ? unitPrice * qty + SHIPPING_FEE : 0;

  unitEl.textContent = `NT$ ${unitPrice.toLocaleString()}`;
  totalEl.textContent = `NT$ ${total.toLocaleString()}`;
  totalEl.dataset.rawTotal = String(total);
}

async function loadInquiries() {
  const tbody = document.getElementById("inquiry-tbody");
  if (!tbody) return;

  try {
    const res = await fetch(`${API_BASE}/api/inquiries`);
    const rows = await res.json();

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="muted">目前沒有詢價紀錄。</td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map((r) => {
        const statusClass = r.status === "已回覆" || r.status === "已結案" ? "replied" : "";
        return `
          <tr>
            <td>#${escapeHtml(r.id)}</td>
            <td>${escapeHtml(r.customer_name)}<br /><span class="muted">${escapeHtml(r.company)}</span></td>
            <td>${escapeHtml(r.product_name)} (${escapeHtml(r.product_id)})</td>
            <td>${escapeHtml(r.quantity)}</td>
            <td>NT$ ${Number(r.estimated_total).toLocaleString()}</td>
            <td><span class="status-pill ${statusClass}">${escapeHtml(r.status)}</span></td>
            <td>${r.admin_reply ? escapeHtml(r.admin_reply) : '<span class="muted">尚未回覆</span>'}</td>
            <td>${escapeHtml(r.created_at)}</td>
          </tr>
        `;
      })
      .join("");
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="8" class="muted">載入詢價紀錄失敗：${escapeHtml(err.message)}</td></tr>`;
  }
}

async function handleInquirySubmit(event) {
  event.preventDefault();
  const msg = document.getElementById("form-message");
  const qty = Number(document.getElementById("quantity").value);

  if (!Number.isFinite(qty) || qty < 1) {
    msg.style.color = "#b91c1c";
    msg.textContent = "採購數量必須大於等於 1";
    return;
  }

  msg.style.color = "#475569";
  msg.textContent = "送出中...";

  const rawTotal = document.getElementById("estimated-total").dataset.rawTotal || "0";
  const payload = {
    customer_name: document.getElementById("customer-name").value.trim(),
    company: document.getElementById("company").value.trim(),
    email: document.getElementById("email").value.trim(),
    product_id: document.getElementById("product-select").value,
    quantity: Math.floor(qty),
    estimated_total: Number(rawTotal),
    notes: document.getElementById("notes").value.trim(),
  };

  try {
    const res = await fetch(`${API_BASE}/api/inquiries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      msg.style.color = "#b91c1c";
      msg.textContent = `送出失敗：${err.detail || res.status}`;
      showToast(msg.textContent, "error");
      return;
    }

    msg.style.color = "#15803d";
    msg.textContent = "詢價單已成功送出，我們將盡快與您聯繫！";
    showToast("詢價單已送出並儲存至資料庫", "success");
    document.getElementById("inquiry-form").reset();
    document.getElementById("quantity").value = "2";
    updateEstimate();
    loadInquiries();
  } catch (err) {
    msg.style.color = "#b91c1c";
    msg.textContent = `送出失敗：${err.message}`;
  }
}
