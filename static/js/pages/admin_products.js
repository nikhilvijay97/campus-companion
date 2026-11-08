(() => {
  const grid = document.getElementById("ap-grid");
  const pag = document.getElementById("ap-pagination");
  const tabs = document.querySelectorAll(".tab-btn");
  let currentStatus = "PENDING";
  let currentPage = 1;

  tabs.forEach(t => t.addEventListener("click", () => {
    tabs.forEach(x => x.classList.remove("active")); t.classList.add("active");
    currentStatus = t.dataset.status; load(1);
  }));

  async function load(page = 1) {
    currentPage = page;
    grid.innerHTML = CC.skeletonCards(6);
    try {
      const data = await CC.apiFetch("/products" + CC.qs({ approval_status: currentStatus, page }));
      const results = data.results || data;
      if (!results.length) {
        grid.innerHTML = CC.emptyState("🛍️", `No ${currentStatus.toLowerCase()} products`, "Check back later.");
        pag.innerHTML = "";
        return;
      }
      grid.innerHTML = `<div class="grid-cards stagger">${results.map(p => `
        <div class="p-card card-hover">
          <div class="thumb">${p.images && p.images[0] ? `<img src="${p.images[0].image}">` : `<div class="no-img">🖼️</div>`}
            <span class="badge badge-${p.approval_status === "APPROVED" ? "success" : p.approval_status === "REJECTED" ? "danger" : "warning"} badge-pos">${p.approval_status}</span>
          </div>
          <div class="body">
            <strong class="name">${CC.escapeHtml(p.product_name)}</strong>
            <div class="price">${CC.money(p.price)}</div>
            <div class="meta">👤 ${CC.escapeHtml(p.seller_name || "")}</div>
          </div>
          <div class="foot">
            ${p.approval_status === "PENDING" ? `<button class="btn btn-success btn-sm w-full" data-approve="${p.id}">Approve</button><button class="btn btn-danger btn-sm w-full" data-reject="${p.id}">Reject</button>` : `<a href="/marketplace/${p.id}/" class="btn btn-secondary btn-sm w-full">View</a>`}
          </div>
        </div>`).join("")}</div>`;
      Cards.paginationControls(pag, { next: data.next, previous: data.previous, current: currentPage }, (dir) => {
        load(dir === "next" ? currentPage + 1 : Math.max(1, currentPage - 1));
      });
      grid.querySelectorAll("[data-approve]").forEach(b => b.addEventListener("click", () => act(b.dataset.approve, "approve")));
      grid.querySelectorAll("[data-reject]").forEach(b => b.addEventListener("click", () => act(b.dataset.reject, "reject")));
    } catch (e) { grid.innerHTML = CC.emptyState("⚠️", "Couldn't load products", CC.firstError(e.data)); }
  }

  async function act(productId, action) {
    try {
      await CC.apiFetch("/approve-product", { method: "POST", body: { product_id: productId, action } });
      CC.toast(`Product ${action}d.`, "success");
      load(currentPage);
    } catch (e) { CC.toast(CC.firstError(e.data), "error"); }
  }

  load(1);
})();
