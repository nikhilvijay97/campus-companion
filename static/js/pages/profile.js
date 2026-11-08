(async () => {
  const wrap = document.getElementById("profile-wrap");
  try {
    const [p, points] = await Promise.all([CC.apiFetch("/profile"), CC.apiFetch("/points")]);
    const level = (p.contributor_level || "bronze").toLowerCase();
    wrap.innerHTML = `
      <div class="card card-pad text-center fade-in">
        <div class="avatar" style="width:96px;height:96px;font-size:32px;margin:0 auto 14px">
          ${p.profile_photo ? `<img src="${p.profile_photo}">` : (p.full_name || "?")[0].toUpperCase()}
        </div>
        <h3>${CC.escapeHtml(p.full_name)}</h3>
        <p class="muted" style="font-size:13px">${CC.escapeHtml(p.admission_number)}</p>
        <span class="badge badge-${level} mb-2">${p.contributor_level} Contributor</span>
        <hr class="divider">
        <div class="kv-row"><span>Email</span><span>${CC.escapeHtml(p.college_email)}</span></div>
        <div class="kv-row"><span>Phone</span><span>${CC.escapeHtml(p.phone_number)}</span></div>
        <div class="kv-row"><span>Department</span><span>${CC.escapeHtml(p.department_name || "—")}</span></div>
        <div class="kv-row"><span>Semester</span><span>${CC.escapeHtml(p.semester_name || "—")}</span></div>
        <div class="kv-row"><span>Status</span><span><span class="badge badge-success">${p.status}</span></span></div>
      </div>
      <div class="fade-in">
        <div class="stat-grid mb-2">
          <div class="stat-card card"><div class="ic bg-brand">🏆</div><div class="val">${p.reward_points}</div><div class="lbl">Reward Points</div></div>
          <div class="stat-card card"><div class="ic bg-teal">🛍️</div><div class="val">${p.products_listed}</div><div class="lbl">Products Listed</div></div>
          <div class="stat-card card"><div class="ic bg-blue">💰</div><div class="val">${p.products_sold}</div><div class="lbl">Products Sold</div></div>
          <div class="stat-card card"><div class="ic bg-violet">📚</div><div class="val">${p.resources_shared}</div><div class="lbl">Resources Shared</div></div>
        </div>
        <div class="section-title">Points History</div>
        <div class="card" id="points-history"></div>
      </div>
    `;
    const historyEl = document.getElementById("points-history");
    const hist = points.history || [];
    if (!hist.length) {
      historyEl.innerHTML = CC.emptyState("🏆", "No points yet", "Upload approved notes or papers to start earning.");
    } else {
      historyEl.innerHTML = `<table class="data-table"><thead><tr><th>Reason</th><th>Points</th><th>Date</th></tr></thead><tbody>
        ${hist.map(h => `<tr><td>${CC.escapeHtml(h.reason)}</td><td><b style="color:${h.points >= 0 ? "var(--green-500)" : "var(--rose-500)"}">${h.points >= 0 ? "+" : ""}${h.points}</b></td><td class="muted">${CC.timeAgo(h.date)}</td></tr>`).join("")}
      </tbody></table>`;
    }
  } catch (e) {
    wrap.innerHTML = CC.emptyState("⚠️", "Could not load profile", CC.firstError(e.data));
  }
})();
