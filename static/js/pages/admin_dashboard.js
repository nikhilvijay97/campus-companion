(async () => {
  const statsEl = document.getElementById("ad-stats");
  const catEl = document.getElementById("ad-categories");
  const studEl = document.getElementById("ad-students");
  const actEl = document.getElementById("ad-activity");
  statsEl.innerHTML = Array(6).fill('<div class="skeleton" style="height:120px"></div>').join("");
  try {
    const d = await CC.apiFetch("/admin/dashboard");
    const c = d.cards;
    const cards = [
      ["🧑‍🎓", "bg-brand", c.total_students, "Total Students", `${c.pending_students} pending`],
      ["🛒", "bg-teal", c.marketplace_products, "Marketplace Products", `${c.pending_products} pending`],
      ["📦", "bg-violet", c.rental_items, "Rental Items", ""],
      ["📄", "bg-amber", c.resources, "Shared Resources", `${c.pending_resources} pending`],
      ["🎁", "bg-rose", c.reward_requests, "Pending Redemptions", ""],
      ["🚨", "bg-blue", c.reports, "Open Reports", ""],
    ];
    statsEl.innerHTML = cards.map(([ic, cls, val, lbl, sub]) => `
      <div class="stat-card card fade-in"><div class="ic ${cls}">${ic}</div><div class="val">${val}</div><div class="lbl">${lbl}</div>${sub ? `<div class="delta up">${sub}</div>` : ""}</div>`).join("");

    const cats = d.charts.popular_categories;
    catEl.innerHTML = cats.length ? cats.map(x => `
      <div class="kv-row"><span>${CC.escapeHtml(x.category__category_name || "Uncategorized")}</span><span>${x.total}</span></div>`).join("")
      : CC.emptyState("📊", "No data yet", "Categories will appear as products get approved.");

    const students = d.charts.most_active_students;
    studEl.innerHTML = students.length ? students.map((x, i) => `
      <div class="kv-row"><span>#${i + 1} ${CC.escapeHtml(x.full_name)}</span><span>${x.reward_points} pts</span></div>`).join("")
      : CC.emptyState("🏆", "No data yet", "Top contributors will appear here.");

    const acts = d.latest_activities;
    actEl.innerHTML = acts.length ? `<ul>${acts.map(a => `
      <li class="flex gap-2" style="padding:14px 20px;border-bottom:1px solid #f3f4fb;align-items:flex-start">
        <span class="badge badge-info">${a.action.replace(/_/g, " ")}</span>
        <div class="grow"><p style="margin:0;font-size:13px">${CC.escapeHtml(a.description)}</p><span class="muted" style="font-size:11px">${CC.timeAgo(a.created_at)}</span></div>
      </li>`).join("")}</ul>` : `<div class="card-pad">${CC.emptyState("🗒️", "No activity yet", "Admin actions will be logged here.")}</div>`;
  } catch (e) {
    statsEl.innerHTML = CC.emptyState("⚠️", "Couldn't load dashboard", CC.firstError(e.data));
  }
})();
