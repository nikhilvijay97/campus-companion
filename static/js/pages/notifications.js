(async () => {
  const listEl = document.getElementById("notif-list");
  const TYPE_ICON = { SUCCESS: "✅", WARNING: "⚠️", INFO: "ℹ️", ERROR: "❌" };

  async function load() {
    try {
      const data = await CC.apiFetch("/notifications");
      if (!data.results.length) {
        listEl.innerHTML = CC.emptyState("🔔", "No notifications yet", "You'll see updates about your listings and activity here.");
        return;
      }
      listEl.innerHTML = `<ul class="stagger">${data.results.map(n => `
        <li class="flex gap-2" style="align-items:flex-start;padding:18px 22px;border-bottom:1px solid #f3f4fb;${!n.is_read ? "background:#f7f8ff" : ""}">
          <span style="font-size:20px">${TYPE_ICON[n.notification_type] || "ℹ️"}</span>
          <div class="grow">
            <div class="flex-between"><strong style="font-size:14px">${CC.escapeHtml(n.title)}</strong>${!n.is_read ? '<span class="badge badge-info">New</span>' : ""}</div>
            <p style="margin:4px 0 0;font-size:13px">${CC.escapeHtml(n.message)}</p>
            <span class="muted" style="font-size:11.5px">${CC.timeAgo(n.created_at)}</span>
          </div>
        </li>`).join("")}</ul>`;
    } catch (e) {
      listEl.innerHTML = CC.emptyState("⚠️", "Couldn't load notifications", CC.firstError(e.data));
    }
  }

  document.getElementById("mark-all-btn").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true; btn.innerHTML = '<span class="spinner dark"></span> Marking…';
    try {
      await CC.apiFetch("/notifications", { method: "POST", body: { mark_all_read: true } });
      CC.toast("All notifications marked as read.", "success");
      await load();
    } catch (err) { CC.toast(CC.firstError(err.data), "error"); }
    btn.disabled = false; btn.innerHTML = "✓ Mark all as read";
  });

  load();
})();
