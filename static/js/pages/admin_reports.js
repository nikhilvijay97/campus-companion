(() => {
  const listEl = document.getElementById("arep-list");
  const pag = document.getElementById("arep-pagination");
  const tabs = document.querySelectorAll(".tab-btn");
  const REASON_LABEL = { FAKE_PRODUCT: "Fake Product", SPAM: "Spam", WRONG_CATEGORY: "Wrong Category", INAPPROPRIATE_NOTES: "Inappropriate Notes", DUPLICATE_CONTENT: "Duplicate Content" };
  let currentStatus = "OPEN";
  let currentPage = 1;

  tabs.forEach(t => t.addEventListener("click", () => {
    tabs.forEach(x => x.classList.remove("active")); t.classList.add("active");
    currentStatus = t.dataset.status; load(1);
  }));

  async function load(page = 1) {
    currentPage = page;
    listEl.innerHTML = '<div class="skeleton" style="height:200px"></div>';
    try {
      const data = await CC.apiFetch("/reports" + CC.qs({ status: currentStatus, page }));
      const reports = data.results || data;
      if (!reports.length) {
        listEl.innerHTML = CC.emptyState("🚨", `No ${currentStatus.toLowerCase().replace("_", " ")} reports`, "Check back later.");
        pag.innerHTML = "";
        return;
      }
      listEl.innerHTML = `<div class="table-wrap card"><table class="data-table"><thead><tr><th>Reason</th><th>Target</th><th>Details</th><th>Status</th><th>Filed</th><th></th></tr></thead><tbody>
        ${reports.map(r => `<tr>
          <td>${REASON_LABEL[r.reason] || r.reason}</td>
          <td>${r.target_name ? (r.target_url ? `<a href="${r.target_url}">${CC.escapeHtml(r.target_name)}</a>` : CC.escapeHtml(r.target_name)) : "—"}
            ${r.target_type ? `<span class="muted" style="font-size:11px">(${r.target_type})</span>` : ""}</td>
          <td class="muted">${CC.escapeHtml(r.details || "—")}</td>
          <td><span class="badge badge-${r.status === "OPEN" ? "warning" : r.status === "DISMISSED" ? "neutral" : "danger"}">${r.status}</span></td>
          <td class="muted">${CC.timeAgo(r.created_at)}</td>
          <td class="flex gap-1">
            ${r.status === "OPEN" ? `
              <button class="btn btn-secondary btn-sm" data-act="${r.id}:dismiss">Dismiss</button>
              ${r.target_type !== "user" && r.target_name ? `<button class="btn btn-danger btn-sm" data-act="${r.id}:delete_content">Delete Content</button>` : ""}
              ${r.target_type ? `<button class="btn btn-danger btn-sm" data-act="${r.id}:suspend_user">Suspend User</button>` : ""}` : ""}
          </td>
        </tr>`).join("")}
      </tbody></table></div>`;
      Cards.paginationControls(pag, { next: data.next, previous: data.previous, current: currentPage }, (dir) => {
        load(dir === "next" ? currentPage + 1 : Math.max(1, currentPage - 1));
      });
      listEl.querySelectorAll("[data-act]").forEach(b => b.addEventListener("click", () => {
        const [id, action] = b.dataset.act.split(":");
        if (action !== "dismiss" && !confirm(`Are you sure you want to ${action.replace("_", " ")}?`)) return;
        act(id, action);
      }));
    } catch (e) { listEl.innerHTML = CC.emptyState("⚠️", "Couldn't load reports", CC.firstError(e.data)); }
  }

  async function act(id, action) {
    try {
      await CC.apiFetch("/resolve-report", { method: "POST", body: { report_id: id, action } });
      CC.toast("Report resolved.", "success");
      load(currentPage);
    } catch (e) { CC.toast(CC.firstError(e.data), "error"); }
  }

  load(1);
})();
