(() => {
  const grid = document.getElementById("cm-grid");
  const pag = document.getElementById("cm-pagination");
  const searchEl = document.getElementById("cm-search");
  const deptEl = document.getElementById("cm-department");
  const semEl = document.getElementById("cm-semester");
  const chips = document.querySelectorAll("#type-chips .chip");
  let activeType = "";
  let currentPage = 1;

  const TYPE_ICON = { QUESTION_PAPER: "📝", PDF_NOTES: "📄", HANDWRITTEN_NOTES: "✍️", LAB_RECORD: "🧪" };
  const TYPE_LABEL = { QUESTION_PAPER: "Question Paper", PDF_NOTES: "PDF Notes", HANDWRITTEN_NOTES: "Handwritten Notes", LAB_RECORD: "Lab Record" };

  chips.forEach(c => c.addEventListener("click", () => {
    chips.forEach(x => x.classList.remove("active"));
    c.classList.add("active");
    activeType = c.dataset.type;
    load(1);
  }));

  async function loadDepartments() {
    try {
      const data = await CC.apiFetch("/departments");
      const list = data.results || data;
      deptEl.innerHTML = '<option value="">All Departments</option>' + list.map(d => `<option value="${d.id}">${CC.escapeHtml(d.department_name)}</option>`).join("");
    } catch (e) {}
  }
  deptEl.addEventListener("change", async () => {
    if (!deptEl.value) { semEl.innerHTML = '<option value="">All Semesters</option>'; load(1); return; }
    const data = await CC.apiFetch("/semesters" + CC.qs({ department: deptEl.value }));
    const list = data.results || data;
    semEl.innerHTML = '<option value="">All Semesters</option>' + list.map(s => `<option value="${s.id}">${CC.escapeHtml(s.semester_name)}</option>`).join("");
    load(1);
  });
  semEl.addEventListener("change", () => load(1));

  function resourceCard(r) {
    return `
    <div class="card card-hover card-pad fade-in">
      <div class="flex-between mb-1">
        <span style="font-size:26px">${TYPE_ICON[r.resource_type] || "📁"}</span>
        <span class="badge badge-${r.approval_status === "APPROVED" ? "success" : r.approval_status === "REJECTED" ? "danger" : "warning"}">${r.approval_status}</span>
      </div>
      <strong style="font-size:14.5px">${CC.escapeHtml(r.title)}</strong>
      <p style="font-size:12.5px;margin:4px 0 10px">${TYPE_LABEL[r.resource_type]} · ${CC.escapeHtml(r.subject_name || "")}</p>
      ${r.resource_type === "QUESTION_PAPER" ? `<div class="meta muted" style="font-size:11.5px;margin-bottom:8px">${CC.escapeHtml(r.exam_type || "")} · ${r.exam_year || ""}</div>` : ""}
      <div class="flex-between">
        <span class="muted" style="font-size:11.5px">👤 ${CC.escapeHtml(r.uploader_name || "Student")}</span>
        <span class="muted" style="font-size:11.5px">⬇ ${r.download_count}</span>
      </div>
      <button class="btn btn-secondary btn-sm btn-block mt-2" data-download="${r.id}">Download</button>
    </div>`;
  }

  async function load(page = 1) {
    currentPage = page;
    grid.innerHTML = CC.skeletonCards(8);
    try {
      const data = await CC.apiFetch("/resources" + CC.qs({
        search: searchEl.value, resource_type: activeType, department: deptEl.value, semester: semEl.value, page,
      }));
      const results = data.results || data;
      if (!results.length) {
        grid.innerHTML = CC.emptyState("📚", "No resources found", "Be the first to share notes for this filter.",
          `<a href="/community/upload/" class="btn btn-primary">+ Share a Resource</a>`);
        pag.innerHTML = ""; return;
      }
      grid.innerHTML = `<div class="grid-cards stagger">${results.map(resourceCard).join("")}</div>`;
      grid.querySelectorAll("[data-download]").forEach(btn => btn.addEventListener("click", async () => {
        try {
          const res = await CC.apiFetch(`/resources/${btn.dataset.download}/download`, { method: "POST" });
          if (res.file_path) window.open(res.file_path, "_blank");
          CC.toast("Download started.", "success");
        } catch (e) { CC.toast(CC.firstError(e.data), "error"); }
      }));
      const paginationHtml = data.next || data.previous ? `
        <button ${!data.previous ? "disabled" : ""} data-page="prev">‹</button>
        <button class="active">${currentPage}</button>
        <button ${!data.next ? "disabled" : ""} data-page="next">›</button>` : "";
      pag.innerHTML = paginationHtml;
      pag.querySelectorAll("[data-page]").forEach(b => b.addEventListener("click", () => load(b.dataset.page === "next" ? currentPage + 1 : Math.max(1, currentPage - 1))));
    } catch (e) { grid.innerHTML = CC.emptyState("⚠️", "Couldn't load resources", CC.firstError(e.data)); }
  }

  searchEl.addEventListener("input", CC.debounce(() => load(1), 400));
  loadDepartments();
  load(1);
})();
