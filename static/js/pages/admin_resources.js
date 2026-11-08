(() => {
  const grid = document.getElementById("ar-grid");
  const pag = document.getElementById("ar-pagination");
  const tabs = document.querySelectorAll(".tab-btn");
  const TYPE_ICON = { QUESTION_PAPER: "📝", PDF_NOTES: "📄", HANDWRITTEN_NOTES: "✍️", LAB_RECORD: "🧪" };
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
      const data = await CC.apiFetch("/resources" + CC.qs({ approval_status: currentStatus, page }));
      const results = data.results || data;
      if (!results.length) {
        grid.innerHTML = CC.emptyState("📚", `No ${currentStatus.toLowerCase()} resources`, "Check back later.");
        pag.innerHTML = "";
        return;
      }
      grid.innerHTML = `<div class="grid-cards stagger">${results.map(r => `
        <div class="card card-pad card-hover">
          <div class="flex-between mb-1"><span style="font-size:24px">${TYPE_ICON[r.resource_type] || "📁"}</span>
            <span class="badge badge-${r.approval_status === "APPROVED" ? "success" : r.approval_status === "REJECTED" ? "danger" : "warning"}">${r.approval_status}</span></div>
          <strong>${CC.escapeHtml(r.title)}</strong>
          <p style="font-size:12px;margin:4px 0">${CC.escapeHtml(r.subject_name || "")} ${r.exam_type ? `· ${CC.escapeHtml(r.exam_type)} ${r.exam_year || ""}` : ""}</p>
          <div class="muted" style="font-size:11.5px;margin-bottom:10px">👤 ${CC.escapeHtml(r.uploader_name || "")}</div>
          ${r.approval_status === "PENDING" ? `<div class="flex gap-1"><button class="btn btn-success btn-sm w-full" data-approve="${r.id}">Approve</button><button class="btn btn-danger btn-sm w-full" data-reject="${r.id}">Reject</button></div>` : `<div class="muted" style="font-size:11.5px">${r.reward_points_awarded ? `+${r.reward_points_awarded} pts awarded` : ""}</div>`}
        </div>`).join("")}</div>`;
      Cards.paginationControls(pag, { next: data.next, previous: data.previous, current: currentPage }, (dir) => {
        load(dir === "next" ? currentPage + 1 : Math.max(1, currentPage - 1));
      });
      grid.querySelectorAll("[data-approve]").forEach(b => b.addEventListener("click", () => act(b.dataset.approve, "approve")));
      grid.querySelectorAll("[data-reject]").forEach(b => b.addEventListener("click", () => act(b.dataset.reject, "reject")));
    } catch (e) { grid.innerHTML = CC.emptyState("⚠️", "Couldn't load resources", CC.firstError(e.data)); }
  }

  async function act(resourceId, action) {
    try {
      const res = await CC.apiFetch("/approve-resource", { method: "POST", body: { resource_id: resourceId, action } });
      CC.toast(res.detail || `Resource ${action}d.`, res.already_approved ? "info" : "success");
      load(currentPage);
    } catch (e) {
      if (e.status === 409) CC.toast(CC.firstError(e.data) || "Duplicate question paper — auto-rejected.", "warning");
      else CC.toast(CC.firstError(e.data), "error");
      load(currentPage);
    }
  }

  load(1);
})();
