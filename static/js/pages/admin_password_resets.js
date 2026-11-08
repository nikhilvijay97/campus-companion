(() => {
  const listEl = document.getElementById("pr-list");
  const tabs = document.querySelectorAll(".tab-btn");
  const tempEl = document.getElementById("pr-temp");
  let currentStatus = "PENDING";

  tabs.forEach(t => t.addEventListener("click", () => {
    tabs.forEach(x => x.classList.remove("active")); t.classList.add("active");
    currentStatus = t.dataset.status; load();
  }));

  async function load() {
    listEl.innerHTML = '<div class="skeleton" style="height:200px"></div>';
    try {
      const data = await CC.apiFetch("/admin/password-resets" + CC.qs({ status: currentStatus }));
      const rows = data.results || [];
      if (!rows.length) {
        listEl.innerHTML = CC.emptyState("🔑", "No requests", "Password reset requests will appear here.");
        return;
      }
      listEl.innerHTML = `<div class="table-wrap card"><table class="data-table"><thead><tr>
        <th>Admission No.</th><th>College Email</th><th>Status</th><th>Requested</th><th>Handled By</th><th></th>
      </tr></thead><tbody>${rows.map(r => `
        <tr>
          <td><strong>${CC.escapeHtml(r.admission_number)}</strong></td>
          <td class="muted">${CC.escapeHtml(r.college_email)}</td>
          <td><span class="badge badge-${r.status === "PENDING" ? "warning" : "success"}">${r.status}</span></td>
          <td class="muted">${CC.timeAgo(r.created_at)}</td>
          <td class="muted">${CC.escapeHtml(r.handled_by || "—")}</td>
          <td class="flex gap-1">
            ${r.status === "PENDING" ? `
              <button class="btn btn-secondary btn-sm" data-handle="${r.id}">Mark Handled</button>
              <button class="btn btn-primary btn-sm" data-temp="${r.id}">Set Temp Password</button>` : ""}
          </td>
        </tr>`).join("")}</tbody></table></div>`;
      listEl.querySelectorAll("[data-handle]").forEach(b => b.addEventListener("click", () => act(b.dataset.handle, "handle")));
      listEl.querySelectorAll("[data-temp]").forEach(b => b.addEventListener("click", () => {
        if (!confirm("Generate a new temporary password for this student? Their current password will stop working.")) return;
        act(b.dataset.temp, "set_temp_password");
      }));
    } catch (e) { listEl.innerHTML = CC.emptyState("⚠️", "Couldn't load requests", CC.firstError(e.data)); }
  }

  async function act(id, action) {
    try {
      const res = await CC.apiFetch(`/admin/password-resets/${id}`, { method: "POST", body: { action } });
      if (res.temporary_password) {
        tempEl.innerHTML = `<div class="card card-pad" style="border:2px solid var(--green-500)">
          <strong>Temporary password (shown once):</strong>
          <div style="font-family:monospace;font-size:20px;margin:10px 0;padding:10px;background:#f6f7fb;border-radius:8px">${CC.escapeHtml(res.temporary_password)}</div>
          <p class="muted" style="font-size:12px">Copy it now and share it securely. It will not be shown again.</p>
        </div>`;
      }
      CC.toast(res.detail || "Request updated.", "success");
      load();
    } catch (e) { CC.toast(CC.firstError(e.data), "error"); }
  }

  load();
})();
