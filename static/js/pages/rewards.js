(async () => {
  const pointsEl = document.getElementById("rw-points");
  const badgeEl = document.getElementById("rw-badge");
  const historyEl = document.getElementById("rw-history");
  const redemptionEl = document.getElementById("rw-redemptions");
  const redeemForm = document.getElementById("redeem-form");
  const redeemTypeSelect = document.getElementById("redeem-type");
  const redeemPointsInput = document.getElementById("redeem-points-input");

  let OPTIONS = [];
  let currentPoints = 0;

  const ENTRY_LABEL = { EARN: "Earned", DEDUCT: "Redeemed", REFUND: "Refunded", CLAWBACK: "Reversed" };
  const STATUS_BADGE = { PENDING: "warning", APPROVED: "success", REJECTED: "danger" };

  async function loadOptions() {
    try {
      const data = await CC.apiFetch("/reward-options");
      OPTIONS = data.results || [];
      redeemTypeSelect.innerHTML = OPTIONS.map(o =>
        `<option value="${CC.escapeHtml(o.reward_type)}">${CC.escapeHtml(o.label)} — ${o.cost} pts</option>`
      ).join("");
      syncCost();
    } catch (e) {
      redeemTypeSelect.innerHTML = '<option value="">Could not load rewards</option>';
    }
  }

  function syncCost() {
    const opt = OPTIONS.find(o => o.reward_type === redeemTypeSelect.value);
    redeemPointsInput.value = opt ? opt.cost : "";
  }
  redeemTypeSelect.addEventListener("change", syncCost);

  async function refresh() {
    try {
      const data = await CC.apiFetch("/points");
      currentPoints = data.reward_points;
      pointsEl.textContent = data.reward_points;
      badgeEl.textContent = `${data.contributor_level} Contributor`;
      const hist = data.history || [];
      if (!hist.length) {
        historyEl.innerHTML = CC.emptyState("🏆", "No points yet", "Upload approved notes or papers to start earning.");
      } else {
        historyEl.innerHTML = `<table class="data-table"><thead><tr><th>Reason</th><th>Type</th><th>Points</th><th>Date</th></tr></thead><tbody>
          ${hist.map(h => `<tr>
            <td>${CC.escapeHtml(h.reason)}</td>
            <td class="muted">${ENTRY_LABEL[h.entry_type] || h.entry_type || "Earned"}</td>
            <td><b style="color:${h.points >= 0 ? "var(--green-500)" : "var(--rose-500)"}">${h.points >= 0 ? "+" : ""}${h.points}</b></td>
            <td class="muted">${CC.timeAgo(h.date)}</td></tr>`).join("")}
        </tbody></table>`;
      }
    } catch (e) {
      pointsEl.textContent = "—";
      historyEl.innerHTML = CC.emptyState("⚠️", "Couldn't load rewards", CC.firstError(e.data));
    }
  }

  async function loadRedemptions() {
    try {
      const data = await CC.apiFetch("/redemptions");
      const list = data.results || [];
      if (!list.length) {
        redemptionEl.innerHTML = CC.emptyState("🎁", "No redemption requests yet", "Redeem a reward to get started.");
        return;
      }
      redemptionEl.innerHTML = `<div class="table-wrap"><table class="data-table"><thead><tr><th>Reward</th><th>Points</th><th>Status</th><th>Requested</th></tr></thead><tbody>
        ${list.map(r => `<tr>
          <td>${CC.escapeHtml(r.reward_type)}</td>
          <td>${r.requested_points}</td>
          <td><span class="badge badge-${STATUS_BADGE[r.status] || "neutral"}">${r.status}</span></td>
          <td class="muted">${CC.timeAgo(r.date)}</td>
        </tr>`).join("")}</tbody></table></div>`;
    } catch (e) {
      redemptionEl.innerHTML = CC.emptyState("⚠️", "Couldn't load redemption history", CC.firstError(e.data));
    }
  }

  redeemForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("redeem-btn");
    const general = document.getElementById("redeem-general");
    general.classList.remove("show"); general.textContent = "";
    const opt = OPTIONS.find(o => o.reward_type === redeemTypeSelect.value);
    if (!opt) { general.textContent = "Choose a reward."; general.classList.add("show"); return; }
    if (opt.cost > currentPoints) {
      general.textContent = `You need ${opt.cost - currentPoints} more points for this reward.`;
      general.classList.add("show");
      return;
    }
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Redeeming…';
    try {
      // Only the reward name is sent; the server computes the cost.
      await CC.apiFetch("/redeem", { method: "POST", body: { reward_type: opt.reward_type } });
      CC.toast("Redemption request submitted! Await admin approval.", "success", 6000);
      await Promise.all([refresh(), loadRedemptions()]);
    } catch (err) {
      general.textContent = CC.firstError(err.data); general.classList.add("show");
    }
    btn.disabled = false; btn.innerHTML = "Redeem Now";
  });

  await loadOptions();
  await Promise.all([refresh(), loadRedemptions()]);
})();
