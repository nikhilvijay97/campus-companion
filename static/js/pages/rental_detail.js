(async () => {
  const wrap = document.getElementById("detail-wrap");
  const reqSection = document.getElementById("requests-section");
  let rental, me;
  try {
    [rental, me] = await Promise.all([CC.apiFetch(`/rentals/${RENTAL_ID}`), CC.apiFetch("/profile")]);
  } catch (e) {
    wrap.innerHTML = CC.emptyState("⚠️", "Rental item not found", "This listing may have been removed.");
    return;
  }

  const isOwner = rental.owner === me.id;
  const images = rental.images && rental.images.length ? rental.images : [{ image: null }];

  wrap.innerHTML = `
    <div class="fade-in">
      <div class="detail-gallery" id="main-img">
        ${images[0].image ? `<img src="${images[0].image}">` : `<div class="flex-center" style="height:100%;color:var(--ink-300);font-size:40px">🖼️</div>`}
      </div>
      ${images.length > 1 ? `<div class="thumb-row">${images.map((im, i) => im.image ? `<img src="${im.image}" class="${i === 0 ? "active" : ""}" data-thumb="${im.image}">` : "").join("")}</div>` : ""}
    </div>
    <div class="fade-in">
      <span class="badge badge-${rental.approval_status === "APPROVED" ? "success" : rental.approval_status === "REJECTED" ? "danger" : "warning"} mb-1">${rental.approval_status}</span>
      <h1>${CC.escapeHtml(rental.item_name)}</h1>
      <div class="price" style="font-size:28px;margin-bottom:14px">${CC.money(rental.rent_price)} <span style="font-size:12px;color:var(--ink-400);font-weight:600">/ period</span></div>
      <p>${CC.escapeHtml(rental.description)}</p>
      <div class="card card-pad mb-2" style="background:#fafbff">
        <div class="kv-row"><span>Owner</span><span>${CC.escapeHtml(rental.owner_name)}</span></div>
        <div class="kv-row"><span>Deposit</span><span>${CC.money(rental.deposit)}</span></div>
        <div class="kv-row"><span>Available From</span><span>${rental.available_from}</span></div>
        <div class="kv-row"><span>Available Until</span><span>${rental.available_until}</span></div>
      </div>
      <div id="action-row"></div>
    </div>
  `;

  document.querySelectorAll("[data-thumb]").forEach(t => t.addEventListener("click", () => {
    document.getElementById("main-img").innerHTML = `<img src="${t.dataset.thumb}">`;
    document.querySelectorAll("[data-thumb]").forEach(x => x.classList.remove("active"));
    t.classList.add("active");
  }));

  const actionRow = document.getElementById("action-row");

  if (isOwner) {
    actionRow.innerHTML = `<div class="flex gap-2"><a href="/rentals/${rental.id}/edit/" class="btn btn-secondary">✏️ Edit</a></div>`;
    reqSection.innerHTML = `<div class="section-title">Rental Requests</div><div class="card" id="req-list"><div class="card-pad"><div class="skeleton skel-line"></div></div></div>`;
    try {
      const data = await CC.apiFetch("/rental-request");
      const mine = (data.results || data).filter(r => r.rental_item === rental.id);
      const listEl = document.getElementById("req-list");
      if (!mine.length) {
        listEl.innerHTML = CC.emptyState("📭", "No requests yet", "Requests to rent this item will show up here.");
      } else {
        listEl.innerHTML = `<table class="data-table"><thead><tr><th>Requester</th><th>Dates</th><th>Status</th><th></th></tr></thead><tbody>
          ${mine.map(r => `<tr>
            <td>${CC.escapeHtml(r.requester_name)}</td>
            <td>${r.rental_start} → ${r.rental_end}</td>
            <td><span class="badge badge-${r.status === "ACCEPTED" ? "success" : r.status === "REJECTED" ? "danger" : r.status === "COMPLETED" ? "info" : "warning"}">${r.status}</span></td>
            <td class="flex gap-1">
              ${r.status === "PENDING" ? `<button class="btn btn-success btn-sm" data-accept="${r.id}">Accept</button><button class="btn btn-danger btn-sm" data-reject="${r.id}">Reject</button>` : ""}
              ${r.status === "ACCEPTED" ? `<button class="btn btn-secondary btn-sm" data-complete="${r.id}">Mark Completed</button>` : ""}
            </td>
          </tr>`).join("")}
        </tbody></table>`;
        listEl.querySelectorAll("[data-accept]").forEach(b => b.addEventListener("click", () => actOn(b.dataset.accept, "accept")));
        listEl.querySelectorAll("[data-reject]").forEach(b => b.addEventListener("click", () => actOn(b.dataset.reject, "reject")));
        listEl.querySelectorAll("[data-complete]").forEach(b => b.addEventListener("click", () => actOn(b.dataset.complete, "complete")));
      }
    } catch (e) {
      document.getElementById("req-list").innerHTML = CC.emptyState("⚠️", "Couldn't load requests", CC.firstError(e.data));
    }
  } else {
    actionRow.innerHTML = `
      <div class="card card-pad mb-2">
        <h3 style="font-size:15px">Request to Rent</h3>
        <form id="rent-request-form">
          <div class="row-2">
            <div class="field"><label>Start Date</label><input class="input" type="date" name="rental_start" required></div>
            <div class="field"><label>End Date</label><input class="input" type="date" name="rental_end" required></div>
          </div>
          <div class="error-text show" id="rr-general"></div>
          <button class="btn btn-primary btn-block mt-1" type="submit" id="rr-submit">Send Rent Request</button>
        </form>
      </div>
      <a href="/chat/${rental.owner}/" class="btn btn-secondary btn-block">💬 Message Owner</a>
    `;
    document.getElementById("rent-request-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("rr-submit");
      const general = document.getElementById("rr-general");
      general.classList.remove("show"); general.textContent = "";
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Sending…';
      try {
        const payload = Object.fromEntries(new FormData(e.target).entries());
        payload.rental_item = rental.id;
        await CC.apiFetch("/rental-request", { method: "POST", body: payload });
        CC.toast("Rent request sent to the owner!", "success");
        e.target.reset();
      } catch (err) {
        general.textContent = CC.firstError(err.data); general.classList.add("show");
      }
      btn.disabled = false; btn.innerHTML = "Send Rent Request";
    });
  }

  async function actOn(id, verb) {
    try {
      await CC.apiFetch(`/rental-request/${id}/${verb}`, { method: "POST" });
      CC.toast(`Request ${verb}ed.`, "success");
      setTimeout(() => window.location.reload(), 600);
    } catch (e) { CC.toast(CC.firstError(e.data), "error"); }
  }
})();
