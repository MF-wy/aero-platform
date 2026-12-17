let latestLoadedProducts = [];

function renderProductsView(container) {
  container.innerHTML = `
    <section class="box">
      <h2>
        <span>Aero 新品規格與篩選（Jack 產品展示）</span>
        <span class="muted">支援分類篩選、關鍵字搜尋與詢價暫存同步</span>
      </h2>
      <div class="filter-row">
        <label>
          分類：
          <select id="category-select">
            <option value="全部">全部</option>
            <option value="輸入裝置">輸入裝置</option>
            <option value="簡報配件">簡報配件</option>
            <option value="儲存裝置">儲存裝置</option>
            <option value="音訊裝置">音訊裝置</option>
            <option value="電腦主機">電腦主機</option>
          </select>
        </label>
        <label>
          關鍵字：
          <input type="text" id="keyword-input" placeholder="輸入產品編號、名稱或規格..." />
        </label>
        <button type="button" id="btn-search" class="btn-primary">篩選</button>
        <button type="button" id="btn-reset-filter">重設</button>
      </div>

      <div id="product-grid" class="product-grid">載入中...</div>
    </section>

    <section class="box">
      <h2>
        <span>詢價暫存清單</span>
        <div style="display:flex; gap:8px;">
          <button type="button" id="btn-go-inquiry" class="btn-accent btn-sm">前往填寫詢價單</button>
          <button type="button" id="btn-clear-draft" class="btn-danger btn-sm">清空清單</button>
        </div>
      </h2>
      <ul id="draft-list" class="draft-list">
        <li class="muted">尚未加入任何產品</li>
      </ul>
    </section>
  `;

  document.getElementById("btn-search").addEventListener("click", loadProducts);
  document.getElementById("category-select").addEventListener("change", loadProducts);
  document.getElementById("keyword-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") loadProducts();
  });
  document.getElementById("btn-reset-filter").addEventListener("click", () => {
    document.getElementById("category-select").value = "全部";
    document.getElementById("keyword-input").value = "";
    loadProducts();
  });
  document.getElementById("btn-clear-draft").addEventListener("click", () => {
    clearDraftItems();
    renderDraftList();
    showToast("已清空詢價暫存清單");
  });
  document.getElementById("btn-go-inquiry").addEventListener("click", () => {
    const items = getDraftItems();
    const firstId = items.length ? `?product=${encodeURIComponent(items[0].id)}` : "";
    navigateTo(`#/inquiry${firstId}`);
  });

  renderDraftList();
  loadProducts();
}

async function loadProducts() {
  const categoryEl = document.getElementById("category-select");
  const keywordEl = document.getElementById("keyword-input");
  const grid = document.getElementById("product-grid");
  if (!grid || !categoryEl || !keywordEl) return;

  const category = categoryEl.value;
  const keyword = keywordEl.value.trim();

  const params = new URLSearchParams();
  params.set("active_only", "true");
  if (category && category !== "全部") {
    params.set("category", category);
  }
  if (keyword) {
    params.set("keyword", keyword);
  }

  grid.textContent = "載入中...";

  try {
    const res = await fetch(`${API_BASE}/api/products?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const products = await res.json();
    latestLoadedProducts = products;

    if (!products.length) {
      grid.innerHTML = '<p class="muted">找不到符合條件的上架產品。</p>';
      return;
    }

    grid.innerHTML = products
      .map(
        (p) => `
        <article class="product-card">
          <img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" />
          <h3>${escapeHtml(p.name)}</h3>
          <div class="muted">編號：${escapeHtml(p.id)} ｜ 分類：${escapeHtml(p.category)}</div>
          <p class="product-specs">${escapeHtml(p.specs)}</p>
          <div class="price-text">NT$ ${Number(p.price).toLocaleString()}</div>
          <div class="card-actions">
            <button type="button" data-draft-id="${escapeHtml(p.id)}">加入暫存清單</button>
            <button type="button" class="btn-primary" data-inquire-id="${escapeHtml(p.id)}">立即詢價</button>
          </div>
        </article>
      `
      )
      .join("");

    grid.querySelectorAll("[data-draft-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const product = latestLoadedProducts.find((item) => item.id === btn.dataset.draftId);
        if (product) {
          addToDraft(product);
          renderDraftList();
        }
      });
    });

    grid.querySelectorAll("[data-inquire-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        navigateTo(`#/inquiry?product=${encodeURIComponent(btn.dataset.inquireId)}`);
      });
    });
  } catch (err) {
    grid.innerHTML = `<p class="notice-warn">載入產品失敗：${escapeHtml(err.message)}</p>`;
  }
}

function renderDraftList() {
  const ul = document.getElementById("draft-list");
  if (!ul) return;
  const draftItems = getDraftItems();

  if (!draftItems.length) {
    ul.innerHTML = '<li class="muted">尚未加入任何產品，請從上方產品卡片加入。</li>';
    return;
  }

  ul.innerHTML = draftItems
    .map(
      (item, idx) => `
      <li class="draft-item">
        <span>
          <strong>#${idx + 1} [${escapeHtml(item.id)}] ${escapeHtml(item.name)}</strong>
          · 單價 NT$ ${Number(item.price).toLocaleString()} · 建議數量 ${Number(item.quantity) || 1}
        </span>
        <span style="display:flex; gap:6px;">
          <button type="button" class="btn-sm btn-primary" data-use-draft="${escapeHtml(item.id)}" data-use-qty="${Number(item.quantity) || 1}">帶入詢價單</button>
          <button type="button" class="btn-sm btn-danger" data-remove-draft="${idx}">移除</button>
        </span>
      </li>
    `
    )
    .join("");

  ul.querySelectorAll("[data-use-draft]").forEach((btn) => {
    btn.addEventListener("click", () => {
      navigateTo(`#/inquiry?product=${encodeURIComponent(btn.dataset.useDraft)}&qty=${encodeURIComponent(btn.dataset.useQty)}`);
    });
  });

  ul.querySelectorAll("[data-remove-draft]").forEach((btn) => {
    btn.addEventListener("click", () => {
      removeDraftItem(Number(btn.dataset.removeDraft));
      renderDraftList();
    });
  });
}
