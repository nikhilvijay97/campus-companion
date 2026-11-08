(async () => {
  const el = document.getElementById("rp-history");
  const REASON_LABEL = { FAKE_PRODUCT: "Fake Product", SPAM: "Spam", WRONG_CATEGORY: "Wrong Category", INAPPROPRIATE_NOTES: "Inappropriate Notes", DUPLICATE_CONTENT: "Duplicate Content" };
  try {
    const data = await CC.apiFetch("/reports");
    const list = data.results || data;
    if (!list.length) {
      el.innerHTML = CC.emptyState("🚩", "No reports filed", "You haven't reported anything yet.",
        `<a href="/reports/" class="btn btn-primary">Submit a Report</a>`);
      return;
    }
    el.innerHTML = `<div class="table-wrap card"><table class="data-table"><thead><tr><th>Reason</th><th>Details</th><th>Status</th><th>Filed</th></tr></thead><tbody>
      ${list.map(r => `<tr>
        <td>${REASON_LABEL[r.reason] || r.reason}${r.target_name ? ` <span class="muted">(${CC.escapeHtml(r.target_name)})</span>` : ""}</td>
        <td class="muted">${CC.escapeHtml(r.details || "—")}</td>
        <td><span class="badge badge-${r.status === "OPEN" ? "warning" : r.status === "DISMISSED" ? "neutral" : "danger"}">${r.status}</span></td>
        <td class="muted">${CC.timeAgo(r.created_at)}</td>
      </tr>`).join("")}
    </tbody></table></div>`;
  } catch (e) {
    el.innerHTML = CC.emptyState("⚠️", "Couldn't load reports", CC.firstError(e.data));
  }
})();
