function parseRoute() {
  let hash = window.location.hash;

  // Support clean paths / legacy MPA URLs by normalizing to SPA hash routes
  if (!hash) {
    const path = window.location.pathname;
    const search = window.location.search || "";
    if (path === "/inquiry" || path === "/inquiry.html") {
      hash = `#/inquiry${search}`;
    } else if (path === "/admin" || path === "/admin.html") {
      hash = `#/admin${search}`;
    } else {
      hash = `#/products${search}`;
    }
    window.history.replaceState(null, "", hash);
  }

  const cleaned = hash.replace(/^#\/?/, "");
  const [rawRoute, rawQuery = ""] = cleaned.split("?");
  const route = ["products", "inquiry", "admin"].includes(rawRoute) ? rawRoute : "products";
  const queryParams = new URLSearchParams(rawQuery);
  return { route, queryParams };
}

function navigateTo(hashTarget) {
  if (window.location.hash === hashTarget) {
    renderCurrentRoute();
    return;
  }
  window.location.hash = hashTarget;
}

function updateActiveNav(route) {
  document.querySelectorAll(".nav-link[data-route]").forEach((link) => {
    link.classList.toggle("active", link.dataset.route === route);
  });
}

function renderCurrentRoute() {
  const container = document.getElementById("app-view");
  if (!container) return;

  const { route, queryParams } = parseRoute();
  updateActiveNav(route);
  updateDraftBadge();

  if (route === "inquiry") {
    renderInquiryView(container, queryParams);
  } else if (route === "admin") {
    renderAdminView(container);
  } else {
    renderProductsView(container);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  renderUserPanel(() => {
    renderCurrentRoute();
  });
  checkHealthStatus();
  renderCurrentRoute();

  window.addEventListener("hashchange", renderCurrentRoute);
});
