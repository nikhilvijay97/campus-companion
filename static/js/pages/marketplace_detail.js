(async () => {
  const wrap = document.getElementById("detail-wrap");
  let product, me;
  try {
    [product, me] = await Promise.all([CC.apiFetch(`/products/${PRODUCT_ID}`), CC.apiFetch("/profile")]);
  } catch (e) {
    wrap.innerHTML = CC.emptyState("⚠️", "Product not found", "This listing may have been removed.");
    return;
  }

  const isOwner = product.seller === me.id;
  const images = product.images && product.images.length ? product.images : [{ image: null }];
  const conditionLabel = { NEW: "New", LIKE_NEW: "Like New", GOOD: "Good", FAIR: "Fair", USED: "Used" }[product.condition] || product.condition;

  wrap.innerHTML = `
    <div class="fade-in">
      <div class="detail-gallery" id="main-img">
        ${images[0].image ? `<img src="${images[0].image}">` : `<div class="flex-center" style="height:100%;color:var(--ink-300);font-size:40px">🖼️</div>`}
      </div>
      ${images.length > 1 ? `<div class="thumb-row">${images.map((im, i) => im.image ? `<img src="${im.image}" class="${i === 0 ? "active" : ""}" data-thumb="${im.image}">` : "").join("")}</div>` : ""}
    </div>
    <div class="fade-in">
      <div class="flex-between mb-1">
        <span class="badge badge-${product.approval_status === "APPROVED" ? "success" : product.approval_status === "REJECTED" ? "danger" : "warning"}">${product.approval_status}</span>
        ${product.sold ? '<span class="badge badge-danger">SOLD</span>' : '<span class="badge badge-info">Available</span>'}
      </div>
      <h1>${CC.escapeHtml(product.product_name)}</h1>
      <div class="price" style="font-size:30px;margin-bottom:14px">${CC.money(product.price)}</div>
      <p>${CC.escapeHtml(product.description)}</p>
      <div class="card card-pad mb-2" style="background:#fafbff">
        <div class="kv-row"><span>Category</span><span>${CC.escapeHtml(product.category_name)}</span></div>
        <div class="kv-row"><span>Condition</span><span>${conditionLabel}</span></div>
        <div class="kv-row"><span>Seller</span><span>${CC.escapeHtml(product.seller_name)}</span></div>
        <div class="kv-row"><span>Listed</span><span>${CC.timeAgo(product.created_at)}</span></div>
        <div class="kv-row"><span>Views</span><span>${product.views_count || 0}</span></div>
      </div>
      <div class="flex gap-2" id="action-row"></div>
    </div>
  `;

  document.querySelectorAll("[data-thumb]").forEach(t => t.addEventListener("click", () => {
    document.getElementById("main-img").innerHTML = `<img src="${t.dataset.thumb}">`;
    document.querySelectorAll("[data-thumb]").forEach(x => x.classList.remove("active"));
    t.classList.add("active");
  }));

  const actionRow = document.getElementById("action-row");
  if (isOwner) {
    actionRow.innerHTML = `
      <a href="/marketplace/${product.id}/edit/" class="btn btn-secondary">✏️ Edit</a>
      ${!product.sold ? `<button class="btn btn-success" id="mark-sold-btn">✓ Mark as Sold</button>` : ""}
      <button class="btn btn-danger" id="delete-btn">🗑️ Delete</button>
    `;
    document.getElementById("mark-sold-btn")?.addEventListener("click", async () => {
      try {
        await CC.apiFetch(`/products/${product.id}/mark_sold`, { method: "POST" });
        CC.toast("Marked as sold!", "success");
        setTimeout(() => window.location.reload(), 700);
      } catch (e) { CC.toast(CC.firstError(e.data), "error"); }
    });
    document.getElementById("delete-btn")?.addEventListener("click", async () => {
      if (!confirm("Delete this listing? This cannot be undone.")) return;
      try {
        await CC.apiFetch(`/products/${product.id}`, { method: "DELETE" });
        CC.toast("Listing deleted.", "success");
        setTimeout(() => window.location.href = "/marketplace/mine/", 700);
      } catch (e) { CC.toast(CC.firstError(e.data), "error"); }
    });
  } else {
    actionRow.innerHTML = `
      <a href="/chat/${product.seller}/" class="btn btn-primary">💬 Message Seller</a>
      <button class="btn wish-toggle-btn btn-secondary" id="wish-btn">♡ Wishlist</button>
      <button class="btn btn-ghost" id="report-btn" style="color:var(--rose-500)">🚩 Report</button>
    `;
    (async () => {
      const w = await Cards2wishSet();
      const btn = document.getElementById("wish-btn");
      if (w.has(product.id)) btn.innerHTML = "♥ Wishlisted";
      btn.addEventListener("click", async () => {
        try {
          if (btn.innerHTML.includes("♥")) {
            await CC.apiFetch("/wishlist/remove", { method: "DELETE", body: { product: product.id } });
            btn.innerHTML = "♡ Wishlist"; CC.toast("Removed from wishlist.", "info");
          } else {
            await CC.apiFetch("/wishlist/add", { method: "POST", body: { product: product.id } });
            btn.innerHTML = "♥ Wishlisted"; CC.toast("Added to wishlist.", "success");
          }
        } catch (e) { CC.toast(CC.firstError(e.data), "error"); }
      });
    })();
    document.getElementById("report-btn").addEventListener("click", () => openReportModal(product.id));
  }

  async function Cards2wishSet() {
    try { const d = await CC.apiFetch("/wishlist"); return new Set((d.results || d).map(x => x.product)); }
    catch (e) { return new Set(); }
  }

  function openReportModal(productId) {
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML = `
      <div class="modal-box">
        <h3>Report this listing</h3>
        <p class="mb-2">Help us keep the marketplace safe.</p>
        <form id="report-form">
          <div class="field"><label>Reason</label>
            <select class="input" name="reason" required>
              <option value="FAKE_PRODUCT">Fake Product</option>
              <option value="SPAM">Spam</option>
              <option value="WRONG_CATEGORY">Wrong Category</option>
              <option value="DUPLICATE_CONTENT">Duplicate Content</option>
            </select>
          </div>
          <div class="field"><label>Details (optional)</label><textarea class="input" name="details" rows="3"></textarea></div>
          <div class="flex gap-2 mt-2">
            <button type="submit" class="btn btn-danger">Submit Report</button>
            <button type="button" class="btn btn-secondary" id="cancel-report">Cancel</button>
          </div>
        </form>
      </div>`;
    document.body.appendChild(overlay);
    overlay.querySelector("#cancel-report").addEventListener("click", () => overlay.remove());
    overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.remove(); });
    overlay.querySelector("#report-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      fd.product = productId;
      try {
        await CC.apiFetch("/reports", { method: "POST", body: fd });
        CC.toast("Report submitted. Our team will review it.", "success");
        overlay.remove();
      } catch (err) { CC.toast(CC.firstError(err.data), "error"); }
    });
  }
})();
