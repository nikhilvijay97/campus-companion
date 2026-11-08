(async () => {
  const grid = document.getElementById("wl-grid");
  grid.innerHTML = CC.skeletonCards(6);
  try {
    await Cards.ensureWishlist();
    const data = await CC.apiFetch("/wishlist");
    const list = data.results || data;
    if (!list.length) {
      grid.innerHTML = CC.emptyState("❤️", "Your wishlist is empty", "Save products you like while browsing the marketplace.",
        `<a href="/marketplace/" class="btn btn-primary">Browse Marketplace</a>`);
      return;
    }
    grid.innerHTML = `<div class="grid-cards stagger">${list.map(w => Cards.productCard(w.product_detail)).join("")}</div>`;
    Cards.bindWishlistButtons(grid);
    grid.querySelectorAll("[data-wish-toggle]").forEach(btn => {
      btn.addEventListener("click", () => setTimeout(() => {
        if (!btn.classList.contains("active")) btn.closest(".p-card").remove();
      }, 200));
    });
  } catch (e) {
    grid.innerHTML = CC.emptyState("⚠️", "Couldn't load wishlist", CC.firstError(e.data));
  }
})();
