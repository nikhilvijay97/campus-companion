(() => {
  const grid = document.getElementById("arn-grid");
  const pag = document.getElementById("arn-pagination");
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
      const data = await CC.apiFetch("/rentals" + CC.qs({ approval_status: currentStatus, page }));
      const results = data.results || data;
      if (!results.length) {
        grid.innerHTML = CC.emptyState("📦", `No ${currentStatus.toLowerCase()} rentals`, "Check back later.");
        pag.innerHTML = "";
        return;
      }
      grid.innerHTML = `<div class="table-wrap card"><table class="data-table"><thead><tr><th>Item</th><th>Owner</th><th>Price</th><th>Status</th><th>Listed</th><th></th></tr></thead><tbody>
        ${results.map(r => `<tr>
          <td class="flex gap-2" style="align-items:center">
            <div style="width:42px;height:42px;border-radius:8px;overflow:hidden;background:#eef0fa;flex-shrink:0">
              ${r.images && r.images[0] ? `<img src="${r.images[0].image}" style="width:100%;height:100%;object-fit:cover">` : ""}
            </div>
            <a href="/rentals/${r.id}/">${CC.escapeHtml(r.item_name)}</a>
          </td>
          <td>${CC.escapeHtml(r.owner_name || "")}</td>
          <td>${CC.money(r.rent_price)}</td>
          <td><span class="badge badge-${r.approval_status === "APPROVED" ? "success" : r.approval_status === "REJECTED" ? "danger" : "warning"}">${r.approval_status}</span></td>
          <td class="muted">${CC.timeAgo(r.created_at)}</td>
          <td class="flex gap-1">
            ${r.approval_status === "PENDING" ? `<button class="btn btn-success btn-sm" data-approve="${r.id}">Approve</button><button class="btn btn-danger btn-sm" data-reject="${r.id}">Reject</button>` : `<a href="/rentals/${r.id}/" class="btn btn-secondary btn-sm">View</a>`}
          </td>
        </tr>`).join("")}
      </tbody></table></div>`;
      Cards.paginationControls(pag, { next: data.next, previous: data.previous, current: currentPage }, (dir) => {
        load(dir === "next" ? currentPage + 1 : Math.max(1, currentPage - 1));
      });
      grid.querySelectorAll("[data-approve]").forEach(b => b.addEventListener("click", () => act(b.dataset.approve, "approve")));
      grid.querySelectorAll("[data-reject]").forEach(b => b.addEventListener("click", () => act(b.dataset.reject, "reject")));
    } catch (e) { grid.innerHTML = CC.emptyState("⚠️", "Couldn't load rentals", CC.firstError(e.data)); }
  }

  async function act(rentalId, action) {
    try {
      await CC.apiFetch("/approve-rental", { method: "POST", body: { rental_id: rentalId, action } });
      CC.toast(`Rental ${action}d.`, "success");
      load(currentPage);
    } catch (e) { CC.toast(CC.firstError(e.data), "error"); }
  }

  load(1);
})();
