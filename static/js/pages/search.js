(async () => {
  const q = new URLSearchParams(window.location.search).get("q") || "";
  document.getElementById("search-sub").textContent = q ? `Results for "${q}"` : "Enter a search term above.";
  document.getElementById("global-search").value = q;

  const tabs = document.querySelectorAll(".tab-btn");
  const panels = { products: document.getElementById("sr-products"), rentals: document.getElementById("sr-rentals"), resources: document.getElementById("sr-resources") };
  tabs.forEach(t => t.addEventListener("click", () => {
    tabs.forEach(x => x.classList.remove("active")); t.classList.add("active");
    Object.entries(panels).forEach(([k, el]) => el.classList.toggle("hidden", k !== t.dataset.tab));
  }));

  if (!q) { Object.values(panels).forEach(p => p.innerHTML = ""); return; }

  Object.values(panels).forEach(p => p.innerHTML = CC.skeletonCards(4));
  await Cards.ensureWishlist();

  try {
    const data = await CC.apiFetch("/products" + CC.qs({ search: q }));
    const results = data.results || data;
    panels.products.innerHTML = results.length
      ? `<div class="grid-cards stagger">${results.map(Cards.productCard).join("")}</div>`
      : CC.emptyState("🛍️", "No matching products", "Try a different search term.");
    Cards.bindWishlistButtons(panels.products);
  } catch (e) { panels.products.innerHTML = CC.emptyState("⚠️", "Search failed", CC.firstError(e.data)); }

  try {
    const data = await CC.apiFetch("/rentals" + CC.qs({ search: q }));
    const results = data.results || data;
    panels.rentals.innerHTML = results.length
      ? `<div class="grid-cards stagger">${results.map(Cards.rentalCard).join("")}</div>`
      : CC.emptyState("📦", "No matching rentals", "Try a different search term.");
  } catch (e) { panels.rentals.innerHTML = CC.emptyState("⚠️", "Search failed", CC.firstError(e.data)); }

  try {
    const data = await CC.apiFetch("/resources" + CC.qs({ search: q }));
    const results = data.results || data;
    panels.resources.innerHTML = results.length
      ? `<div class="grid-cards stagger">${results.map(r => `
          <div class="card card-pad card-hover"><strong>${CC.escapeHtml(r.title)}</strong>
          <p style="font-size:12.5px;margin:4px 0">${CC.escapeHtml(r.subject_name || "")}</p>
          <span class="badge badge-info">${r.resource_type.replace("_"," ")}</span></div>`).join("")}</div>`
      : CC.emptyState("📚", "No matching resources", "Try a different search term.");
  } catch (e) { panels.resources.innerHTML = CC.emptyState("⚠️", "Search failed", CC.firstError(e.data)); }
})();
