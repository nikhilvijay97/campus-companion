(async () => {
  const ownedPanel = document.getElementById("owned-panel");
  const requestedPanel = document.getElementById("requested-panel");
  const tabs = document.querySelectorAll(".tab-btn");

  tabs.forEach(t => t.addEventListener("click", () => {
    tabs.forEach(x => x.classList.remove("active"));
    t.classList.add("active");
    ownedPanel.classList.toggle("hidden", t.dataset.tab !== "owned");
    requestedPanel.classList.toggle("hidden", t.dataset.tab !== "requested");
  }));

  try {
    const me = await CC.apiFetch("/profile");
    const data = await CC.apiFetch("/rentals" + CC.qs({ owner: me.id }));
    const owned = data.results || data;
    if (!owned.length) {
      ownedPanel.innerHTML = CC.emptyState("📦", "No rental listings yet", "List your first item to start earning.",
        `<a href="/rentals/upload/" class="btn btn-primary">+ List an Item</a>`);
    } else {
      ownedPanel.innerHTML = `<div class="grid-cards stagger">${owned.map(r => `
        <div class="p-card card-hover">
          <a href="/rentals/${r.id}/" class="thumb">${r.images && r.images[0] ? `<img src="${r.images[0].image}">` : `<div class="no-img">🖼️</div>`}
            <span class="badge badge-${r.approval_status === "APPROVED" ? "success" : r.approval_status === "REJECTED" ? "danger" : "warning"} badge-pos">${r.approval_status}</span>
          </a>
          <div class="body"><a href="/rentals/${r.id}/" class="name">${CC.escapeHtml(r.item_name)}</a><div class="price">${CC.money(r.rent_price)}</div></div>
          <div class="foot"><a href="/rentals/${r.id}/edit/" class="btn btn-secondary btn-sm w-full">Edit</a><a href="/rentals/${r.id}/" class="btn btn-primary btn-sm w-full">Manage Requests</a></div>
        </div>`).join("")}</div>`;
    }

    const reqData = await CC.apiFetch("/rental-request");
    const mine = (reqData.results || reqData).filter(r => r.requester === me.id);
    if (!mine.length) {
      requestedPanel.innerHTML = CC.emptyState("📭", "No rent requests yet", "Browse rentals and request an item to borrow.",
        `<a href="/rentals/" class="btn btn-primary">Browse Rentals</a>`);
    } else {
      requestedPanel.innerHTML = `<div class="table-wrap card"><table class="data-table"><thead><tr><th>Item</th><th>Dates</th><th>Status</th></tr></thead><tbody>
        ${mine.map(r => `<tr><td><a href="/rentals/${r.rental_item}/">Rental #${r.rental_item}</a></td><td>${r.rental_start} → ${r.rental_end}</td>
        <td><span class="badge badge-${r.status === "ACCEPTED" ? "success" : r.status === "REJECTED" ? "danger" : r.status === "COMPLETED" ? "info" : "warning"}">${r.status}</span></td></tr>`).join("")}
      </tbody></table></div>`;
    }
  } catch (e) {
    ownedPanel.innerHTML = CC.emptyState("⚠️", "Couldn't load rentals", CC.firstError(e.data));
  }
})();
