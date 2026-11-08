(async () => {
  const grid = document.getElementById("my-grid");
  try {
    const me = await CC.apiFetch("/profile");
    const data = await CC.apiFetch("/products" + CC.qs({ seller: me.id }));
    const results = data.results || data;
    if (!results.length) {
      grid.innerHTML = CC.emptyState("🛍️", "You haven't listed anything yet", "List your first item to start selling.",
        `<a href="/marketplace/upload/" class="btn btn-primary">+ Sell an Item</a>`);
      return;
    }
    grid.innerHTML = `<div class="table-wrap card"><table class="data-table"><thead><tr>
      <th>Item</th><th>Price</th><th>Status</th><th>Sold</th><th>Listed</th><th></th>
    </tr></thead><tbody>${results.map(p => `
      <tr>
        <td class="flex gap-2" style="align-items:center">
          <div style="width:40px;height:40px;border-radius:8px;overflow:hidden;background:#eef0fa;flex-shrink:0">
            ${p.images && p.images[0] ? `<img src="${p.images[0].image}" style="width:100%;height:100%;object-fit:cover">` : ""}
          </div>
          <a href="/marketplace/${p.id}/" style="font-weight:700">${CC.escapeHtml(p.product_name)}</a>
        </td>
        <td>${CC.money(p.price)}</td>
        <td><span class="badge badge-${p.approval_status === "APPROVED" ? "success" : p.approval_status === "REJECTED" ? "danger" : "warning"}">${p.approval_status}</span></td>
        <td>${p.sold ? '<span class="badge badge-neutral">Sold</span>' : '<span class="badge badge-info">Available</span>'}</td>
        <td class="muted">${CC.timeAgo(p.created_at)}</td>
        <td class="flex gap-1">
          <a href="/marketplace/${p.id}/edit/" class="btn btn-secondary btn-sm">Edit</a>
          ${!p.sold ? `<button class="btn btn-success btn-sm" data-sold="${p.id}">Sold</button>` : ""}
          <button class="btn btn-danger btn-sm" data-del="${p.id}">Del</button>
        </td>
      </tr>`).join("")}</tbody></table></div>`;

    grid.querySelectorAll("[data-sold]").forEach(b => b.addEventListener("click", async () => {
      try { await CC.apiFetch(`/products/${b.dataset.sold}/mark_sold`, { method: "POST" }); CC.toast("Marked as sold.", "success"); location.reload(); }
      catch (e) { CC.toast(CC.firstError(e.data), "error"); }
    }));
    grid.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
      if (!confirm("Delete this listing?")) return;
      try { await CC.apiFetch(`/products/${b.dataset.del}`, { method: "DELETE" }); CC.toast("Deleted.", "success"); location.reload(); }
      catch (e) { CC.toast(CC.firstError(e.data), "error"); }
    }));
  } catch (e) {
    grid.innerHTML = CC.emptyState("⚠️", "Couldn't load your listings", CC.firstError(e.data));
  }
})();
