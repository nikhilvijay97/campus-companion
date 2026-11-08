(() => {
  const listEl = document.getElementById("as-list");
  const pag = document.getElementById("as-pagination");
  const tabs = document.querySelectorAll(".tab-btn");
  let currentStatus = "PENDING";
  let currentPage = 1;

  tabs.forEach(t => t.addEventListener("click", () => {
    tabs.forEach(x => x.classList.remove("active")); t.classList.add("active");
    currentStatus = t.dataset.status; load(1);
  }));

  async function load(page = 1) {
    currentPage = page;
    listEl.innerHTML = '<div class="skeleton" style="height:200px"></div>';
    try {
      const data = await CC.apiFetch("/admin/students" + CC.qs({ status: currentStatus, page }));
      const students = data.results || data;
      if (!students.length) {
        listEl.innerHTML = CC.emptyState("🧑‍🎓", `No ${currentStatus.toLowerCase()} students`, "Check back later.");
        pag.innerHTML = "";
        return;
      }
      listEl.innerHTML = `<div class="table-wrap card"><table class="data-table"><thead><tr>
        <th>Student</th><th>Admission No.</th><th>Email</th><th>Department</th><th>Status</th><th></th>
      </tr></thead><tbody>${students.map(u => `
        <tr>
          <td class="flex gap-2" style="align-items:center">
            <div class="avatar" style="width:34px;height:34px;font-size:12px">${u.profile_photo ? `<img src="${u.profile_photo}">` : (u.full_name || "?")[0].toUpperCase()}</div>
            <strong>${CC.escapeHtml(u.full_name)}</strong>
          </td>
          <td>${CC.escapeHtml(u.admission_number)}</td>
          <td class="muted">${CC.escapeHtml(u.college_email)}</td>
          <td>${CC.escapeHtml(u.department_name || "—")}</td>
          <td>
            <span class="badge badge-${u.status === "APPROVED" ? "success" : u.status === "REJECTED" ? "danger" : "warning"}">${u.status}</span>
            ${!u.is_active ? '<span class="badge badge-danger">SUSPENDED</span>' : ""}
          </td>
          <td class="flex gap-1">
            ${u.status === "PENDING" ? `<button class="btn btn-success btn-sm" data-approve="${u.id}">Approve</button><button class="btn btn-danger btn-sm" data-reject="${u.id}">Reject</button>` : ""}
            ${!u.is_active ? `<button class="btn btn-secondary btn-sm" data-restore="${u.id}">Restore</button>` : ""}
          </td>
        </tr>`).join("")}</tbody></table></div>`;
      Cards.paginationControls(pag, { next: data.next, previous: data.previous, current: currentPage }, (dir) => {
        load(dir === "next" ? currentPage + 1 : Math.max(1, currentPage - 1));
      });
      listEl.querySelectorAll("[data-approve]").forEach(b => b.addEventListener("click", () => act(b.dataset.approve, "approve")));
      listEl.querySelectorAll("[data-reject]").forEach(b => b.addEventListener("click", () => act(b.dataset.reject, "reject")));
      listEl.querySelectorAll("[data-restore]").forEach(b => b.addEventListener("click", () => restore(b.dataset.restore)));
    } catch (e) { listEl.innerHTML = CC.emptyState("⚠️", "Couldn't load students", CC.firstError(e.data)); }
  }

  async function act(userId, action) {
    let reason = "";
    if (action === "reject") { reason = prompt("Reason for rejection (optional):") || ""; }
    try {
      await CC.apiFetch("/approve-student", { method: "POST", body: { user_id: userId, action, reason } });
      CC.toast(`Student ${action}d.`, "success");
      load(currentPage);
    } catch (e) { CC.toast(CC.firstError(e.data), "error"); }
  }

  async function restore(userId) {
    try {
      await CC.apiFetch("/admin/restore-user", { method: "POST", body: { user_id: userId } });
      CC.toast("Student account restored.", "success");
      load(currentPage);
    } catch (e) { CC.toast(CC.firstError(e.data), "error"); }
  }

  load(1);
})();
