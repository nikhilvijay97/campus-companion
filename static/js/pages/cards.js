/* Shared rendering helpers for product/rental cards + wishlist toggling. */
const Cards = (() => {
  let wishlistIds = new Set();
  let wishlistLoaded = false;

  async function ensureWishlist() {
    if (wishlistLoaded) return wishlistIds;
    try {
      const data = await CC.apiFetch("/wishlist");
      wishlistIds = new Set((data.results || data).map(w => w.product));
    } catch (e) { /* not fatal */ }
    wishlistLoaded = true;
    return wishlistIds;
  }

  function conditionLabel(c) {
    return { NEW: "New", LIKE_NEW: "Like New", GOOD: "Good", FAIR: "Fair", USED: "Used" }[c] || c;
  }

  function productCard(p) {
    const img = p.images && p.images[0] ? p.images[0].image : null;
    const inWishlist = wishlistIds.has(p.id);
    return `
    <div class="p-card card-hover fade-in" data-product-id="${p.id}">
      <a href="/marketplace/${p.id}/" class="thumb">
        ${img ? `<img src="${img}" alt="${CC.escapeHtml(p.product_name)}">` : `<div class="no-img">🖼️ No Image</div>`}
        ${p.sold ? '<span class="badge badge-danger badge-pos">SOLD</span>' : `<span class="badge badge-neutral badge-pos">${conditionLabel(p.condition)}</span>`}
      </a>
      <button class="wish-btn wish-pos ${inWishlist ? "active" : ""}" data-wish-toggle="${p.id}" title="Add to wishlist">${inWishlist ? "♥" : "♡"}</button>
      <div class="body">
        <a href="/marketplace/${p.id}/" class="name">${CC.escapeHtml(p.product_name)}</a>
        <div class="price">${CC.money(p.price)}</div>
        <div class="meta">👤 ${CC.escapeHtml(p.seller_name || "Student")} · ${CC.escapeHtml(p.category_name || "")}</div>
      </div>
      <div class="foot">
        <a href="/marketplace/${p.id}/" class="btn btn-secondary btn-sm w-full">View Details</a>
      </div>
    </div>`;
  }

  function rentalCard(r) {
    const img = r.images && r.images[0] ? r.images[0].image : null;
    return `
    <div class="p-card card-hover fade-in">
      <a href="/rentals/${r.id}/" class="thumb">
        ${img ? `<img src="${img}" alt="${CC.escapeHtml(r.item_name)}">` : `<div class="no-img">🖼️ No Image</div>`}
        <span class="badge badge-info badge-pos">For Rent</span>
      </a>
      <div class="body">
        <a href="/rentals/${r.id}/" class="name">${CC.escapeHtml(r.item_name)}</a>
        <div class="price">${CC.money(r.rent_price)}<span style="font-size:11px;color:var(--ink-400);font-weight:600"> /period</span></div>
        <div class="meta">👤 ${CC.escapeHtml(r.owner_name || "Student")} · Deposit ${CC.money(r.deposit)}</div>
      </div>
      <div class="foot"><a href="/rentals/${r.id}/" class="btn btn-secondary btn-sm w-full">View Details</a></div>
    </div>`;
  }

  async function bindWishlistButtons(container) {
    container.querySelectorAll("[data-wish-toggle]").forEach(btn => {
      btn.addEventListener("click", async (e) => {
        e.preventDefault(); e.stopPropagation();
        const pid = parseInt(btn.dataset.wishToggle, 10);
        const active = btn.classList.contains("active");
        btn.disabled = true;
        try {
          if (active) {
            await CC.apiFetch("/wishlist/remove", { method: "DELETE", body: { product: pid } });
            btn.classList.remove("active"); btn.textContent = "♡"; wishlistIds.delete(pid);
            CC.toast("Removed from wishlist.", "info");
          } else {
            await CC.apiFetch("/wishlist/add", { method: "POST", body: { product: pid } });
            btn.classList.add("active"); btn.textContent = "♥"; wishlistIds.add(pid);
            CC.toast("Added to wishlist.", "success");
          }
        } catch (err) {
          CC.toast(CC.firstError(err.data), "error");
        }
        btn.disabled = false;
      });
    });
  }

  function paginationControls(container, meta, onPage) {
    if (!meta || (!meta.next && !meta.previous)) { container.innerHTML = ""; return; }
    const current = meta.current || 1;
    container.innerHTML = `
      <button ${!meta.previous ? "disabled" : ""} data-page="prev">‹</button>
      <button class="active">${current}</button>
      <button ${!meta.next ? "disabled" : ""} data-page="next">›</button>`;
    container.querySelectorAll("button[data-page]").forEach(b => b.addEventListener("click", () => onPage(b.dataset.page)));
  }

  return { ensureWishlist, productCard, rentalCard, bindWishlistButtons, paginationControls, conditionLabel };
})();
