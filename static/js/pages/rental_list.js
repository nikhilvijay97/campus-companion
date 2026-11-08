(() => {
  const grid = document.getElementById("rt-grid");
  const pag = document.getElementById("rt-pagination");
  const searchEl = document.getElementById("rt-search");
  const categoryEl = document.getElementById("rt-category");
  let currentPage = 1;

  async function loadCategories() {
    try {
      const data = await CC.apiFetch("/categories");
      const list = data.results || data;
      categoryEl.innerHTML = '<option value="">All Categories</option>' + list.map(c => `<option value="${c.id}">${CC.escapeHtml(c.category_name)}</option>`).join("");
    } catch (e) {}
  }

  async function load(page = 1) {
    currentPage = page;
    grid.innerHTML = CC.skeletonCards(8);
    try {
      const data = await CC.apiFetch("/rentals" + CC.qs({ search: searchEl.value, category: categoryEl.value, page }));
      const results = data.results || data;
      if (!results.length) {
        grid.innerHTML = CC.emptyState("📦", "No rental items found", "Try a different search or list your own item.");
        pag.innerHTML = ""; return;
      }
      grid.innerHTML = `<div class="grid-cards stagger">${results.map(Cards.rentalCard).join("")}</div>`;
      Cards.paginationControls(pag, { next: data.next, previous: data.previous, current: page }, (dir) => {
        load(dir === "next" ? currentPage + 1 : Math.max(1, currentPage - 1));
      });
    } catch (e) { grid.innerHTML = CC.emptyState("⚠️", "Couldn't load rentals", CC.firstError(e.data)); }
  }

  const debouncedLoad = CC.debounce(() => load(1), 400);
  searchEl.addEventListener("input", debouncedLoad);
  categoryEl.addEventListener("change", () => load(1));
  loadCategories();
  load(1);
})();
