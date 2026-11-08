(async () => {
  const statGrid = document.getElementById("stat-grid");
  const activityCard = document.getElementById("activity-card");
  const profileMini = document.getElementById("profile-mini");
  const listingsMini = document.getElementById("my-listings-mini");

  let profile = null, points = null, notifs = null, myProducts = [];

  try {
    [profile, points, notifs] = await Promise.all([
      CC.apiFetch("/profile"),
      CC.apiFetch("/points"),
      CC.apiFetch("/notifications"),
    ]);
  } catch (e) {
    CC.toast("Could not load some dashboard data.", "error");
  }

  try {
    const prodRes = await CC.apiFetch("/products" + CC.qs({ seller: profile ? profile.id : "" }));
    myProducts = prodRes.results || prodRes;
  } catch (e) { /* ignore */ }

  statGrid.innerHTML = `
    <div class="stat-card card fade-in">
      <div class="ic bg-brand">🏆</div>
      <div class="val">${profile ? profile.reward_points : "—"}</div>
      <div class="lbl">Reward Points</div>
      <span class="badge badge-${(profile?.contributor_level || "bronze").toLowerCase()} mt-1">${profile ? profile.contributor_level : ""}</span>
    </div>
    <div class="stat-card card fade-in">
      <div class="ic bg-teal">🛍️</div>
      <div class="val">${profile ? profile.products_listed : "—"}</div>
      <div class="lbl">Products Listed</div>
      <div class="delta up">✓ ${profile ? profile.products_sold : 0} sold</div>
    </div>
    <div class="stat-card card fade-in">
      <div class="ic bg-violet">📚</div>
      <div class="val">${profile ? profile.resources_shared : "—"}</div>
      <div class="lbl">Resources Shared</div>
    </div>
    <div class="stat-card card fade-in">
      <div class="ic bg-rose">🔔</div>
      <div class="val">${notifs ? notifs.unread_count : "—"}</div>
      <div class="lbl">Unread Notifications</div>
    </div>
  `;

  // Recent activity = latest notifications
  const results = notifs ? notifs.results.slice(0, 6) : [];
  if (!results.length) {
    activityCard.innerHTML = CC.emptyState("🗒️", "No recent activity yet", "Start by listing a product or sharing a resource.");
  } else {
    activityCard.innerHTML = `<ul class="stagger">${results.map(n => `
      <li class="flex gap-2" style="align-items:flex-start;padding:16px 20px;border-bottom:1px solid #f3f4fb">
        <span style="font-size:18px">${{SUCCESS:"✅",WARNING:"⚠️",INFO:"ℹ️",ERROR:"❌"}[n.notification_type] || "ℹ️"}</span>
        <div class="grow"><strong style="font-size:13.5px">${CC.escapeHtml(n.title)}</strong>
          <p style="margin:2px 0 0;font-size:12.5px">${CC.escapeHtml(n.message)}</p>
          <span class="muted" style="font-size:11px">${CC.timeAgo(n.created_at)}</span>
        </div>
        ${!n.is_read ? '<span class="badge badge-info">New</span>' : ""}
      </li>`).join("")}</ul>`;
  }

  // Profile mini card
  if (profile) {
    profileMini.innerHTML = `
      <div class="flex gap-2" style="align-items:center;margin-bottom:12px">
        <div class="avatar" style="width:52px;height:52px;font-size:18px">
          ${profile.profile_photo ? `<img src="${profile.profile_photo}">` : (profile.full_name || "?")[0].toUpperCase()}
        </div>
        <div>
          <strong>${CC.escapeHtml(profile.full_name)}</strong>
          <div class="muted" style="font-size:12px">${CC.escapeHtml(profile.department_name || "No department")}</div>
        </div>
      </div>
      <div class="kv-row"><span>Admission No.</span><span>${CC.escapeHtml(profile.admission_number)}</span></div>
      <div class="kv-row"><span>Semester</span><span>${CC.escapeHtml(profile.semester_name || "—")}</span></div>
      <div class="kv-row"><span>Status</span><span><span class="badge badge-success">${profile.status}</span></span></div>
      <a href="/profile/" class="btn btn-secondary btn-block mt-2">View Full Profile</a>
    `;
  } else {
    profileMini.innerHTML = CC.emptyState("⚠️", "Couldn't load profile", "Please refresh the page.");
  }

  // My listings mini
  if (!myProducts.length) {
    listingsMini.innerHTML = CC.emptyState("🛍️", "No listings yet", "List your first item on the marketplace.",
      `<a href="/marketplace/upload/" class="btn btn-primary btn-sm">+ Sell an Item</a>`);
  } else {
    listingsMini.innerHTML = myProducts.slice(0, 3).map(p => `
      <a href="/marketplace/${p.id}/" class="flex gap-2" style="align-items:center;padding:10px 0;border-bottom:1px solid #f3f4fb">
        <div style="width:44px;height:44px;border-radius:10px;overflow:hidden;background:#eef0fa;flex-shrink:0">
          ${p.images && p.images[0] ? `<img src="${p.images[0].image}" style="width:100%;height:100%;object-fit:cover">` : ""}
        </div>
        <div class="grow"><strong style="font-size:13px">${CC.escapeHtml(p.product_name)}</strong><div class="muted" style="font-size:11.5px">${CC.money(p.price)}</div></div>
        <span class="badge badge-${p.approval_status === "APPROVED" ? "success" : p.approval_status === "REJECTED" ? "danger" : "warning"}">${p.approval_status}</span>
      </a>`).join("");
  }
})();
