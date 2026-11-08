(() => {
  const listEl = document.getElementById("arw-list");
  const tabs = document.querySelectorAll(".tab-btn");
  let currentStatus = "PENDING";

  tabs.forEach(t => t.addEventListener("click", () => {
    tabs.forEach(x => x.classList.remove("active")); t.classList.add("active");
    currentStatus = t.dataset.status; load();
  }));

  async function load() {
    listEl.innerHTML = '<div class="skeleton" style="height:200px"></div>';
    try {
      const data = await CC.apiFetch("/admin/redemptions" + CC.qs({ status: currentStatus }));
      if (!data.length) { listEl.innerHTML = CC.emptyState("🎁", `No ${currentStatus.toLowerCase()} redemptions`, "Check back later."); return; }
      listEl.innerHTML = `<div class="table-wrap card"><table class="data-table"><thead><tr><th>Student</th><th>Reward</th><th>Points</th><th>Status</th><th>Requested</th><th></th></tr></thead><tbody>
        ${data.map(r => `<tr>
          <td>${CC.escapeHtml(r.user_name)}</td>
          <td>${CC.escapeHtml(r.reward_type)}</td>
          <td>${r.requested_points}</td>
          <td><span class="badge badge-${r.status === "APPROVED" ? "success" : r.status === "REJECTED" ? "danger" : "warning"}">${r.status}</span></td>
          <td class="muted">${CC.timeAgo(r.date)}</td>
          <td class="flex gap-1">${r.status === "PENDING" ? `<button class="btn btn-success btn-sm" data-approve="${r.id}">Approve</button><button class="btn btn-danger btn-sm" data-reject="${r.id}">Reject</button>` : ""}</td>
        </tr>`).join("")}
      </tbody></table></div>`;
      listEl.querySelectorAll("[data-approve]").forEach(b => b.addEventListener("click", () => act(b.dataset.approve, "approve")));
      listEl.querySelectorAll("[data-reject]").forEach(b => b.addEventListener("click", () => act(b.dataset.reject, "reject")));
    } catch (e) { listEl.innerHTML = CC.emptyState("⚠️", "Couldn't load redemptions", CC.firstError(e.data)); }
  }

  async function act(id, action) {
    try {
      await CC.apiFetch("/approve-redemption", { method: "POST", body: { redemption_id: id, action } });
      CC.toast(`Redemption ${action}d.`, "success");
      load();
    } catch (e) { CC.toast(CC.firstError(e.data), "error"); }
  }

  load();
})();
