(() => {
  const grid = document.getElementById("mp-grid");
  const pag = document.getElementById("mp-pagination");
  const searchEl = document.getElementById("mp-search");
  const categoryEl = document.getElementById("mp-category");
  const conditionEl = document.getElementById("mp-condition");
  const sortEl = document.getElementById("mp-sort");
  let currentPage = 1;

  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get("q")) searchEl.value = urlParams.get("q");

  async function loadCategories() {
    try {
      const data = await CC.apiFetch("/categories");
      const list = data.results || data;
      categoryEl.innerHTML = '<option value="">All Categories</option>' + list.map(c => `<option value="${c.id}">${CC.escapeHtml(c.category_name)}</option>`).join("");
    } catch (e) { /* ignore */ }
  }

  async function load(page = 1) {
    currentPage = page;
    grid.innerHTML = CC.skeletonCards(8);
    await Cards.ensureWishlist();
    try {
      const data = await CC.apiFetch("/products" + CC.qs({
        search: searchEl.value, category: categoryEl.value, condition: conditionEl.value,
        ordering: sortEl.value, page,
      }));
      const results = data.results || data;
      if (!results.length) {
        grid.innerHTML = CC.emptyState("🛍️", "No products found", "Try adjusting your filters or search terms.");
        pag.innerHTML = "";
        return;
      }
      grid.innerHTML = `<div class="grid-cards stagger">${results.map(Cards.productCard).join("")}</div>`;
      Cards.bindWishlistButtons(grid);
      Cards.paginationControls(pag, { next: data.next, previous: data.previous, current: page }, (dir) => {
        load(dir === "next" ? currentPage + 1 : Math.max(1, currentPage - 1));
      });
    } catch (e) {
      grid.innerHTML = CC.emptyState("⚠️", "Couldn't load marketplace", CC.firstError(e.data));
    }
  }

  const debouncedLoad = CC.debounce(() => load(1), 400);
  [searchEl].forEach(el => el.addEventListener("input", debouncedLoad));
  [categoryEl, conditionEl, sortEl].forEach(el => el.addEventListener("change", () => load(1)));

  loadCategories();
  load(1);
})();
