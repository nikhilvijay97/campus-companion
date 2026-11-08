(async () => {
  const form = document.getElementById("product-form");
  const categorySelect = document.getElementById("pf-category");
  const drop = document.getElementById("pf-drop");
  const fileInput = document.getElementById("pf-images");
  const fname = document.getElementById("pf-fname");
  const preview = document.getElementById("pf-preview");
  const existingWrap = document.getElementById("existing-images");
  const removedIds = new Set();
  let existingCount = 0;

  async function loadCategories(selected) {
    const data = await CC.apiFetch("/categories");
    const list = data.results || data;
    categorySelect.innerHTML = '<option value="">Select category</option>' +
      list.map(c => `<option value="${c.id}" ${c.id === selected ? "selected" : ""}>${CC.escapeHtml(c.category_name)}</option>`).join("");
  }

  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("drag"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("drag"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault(); drop.classList.remove("drag");
    fileInput.files = e.dataTransfer.files; showPreview();
  });
  fileInput.addEventListener("change", showPreview);

  function showPreview() {
    preview.innerHTML = "";
    const files = Array.from(fileInput.files);
    fname.textContent = files.length ? `${files.length} file(s) selected` : "";
    files.forEach(f => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = document.createElement("img");
        img.src = e.target.result;
        img.style.cssText = "width:64px;height:64px;object-fit:cover;border-radius:10px";
        preview.appendChild(img);
      };
      reader.readAsDataURL(f);
    });
  }

  function renderExisting(images) {
    existingCount = images.length;
    if (!images.length) { existingWrap.innerHTML = ""; return; }
    existingWrap.innerHTML = "<div class='w-full muted' style='font-size:12px'>Current photos (click × to remove):</div>" +
      images.map(im => `<div style="position:relative">
        <img src="${im.image}" style="width:64px;height:64px;object-fit:cover;border-radius:10px;${removedIds.has(im.id) ? "opacity:.25" : ""}">
        <button type="button" data-remove-image="${im.id}" title="Remove"
          style="position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;border:none;background:#e11d48;color:#fff;cursor:pointer;line-height:18px;padding:0">×</button>
      </div>`).join("");
    existingWrap.querySelectorAll("[data-remove-image]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = parseInt(btn.dataset.removeImage, 10);
        if (removedIds.has(id)) removedIds.delete(id); else removedIds.add(id);
        const allImages = Array.from(existingWrap.querySelectorAll("img")).map(img => ({ id: parseInt(img.closest("div").querySelector("[data-remove-image]").dataset.removeImage, 10), image: img.src }));
        renderExisting(allImages);
      });
    });
  }

  if (PRODUCT_ID) {
    try {
      const p = await CC.apiFetch(`/products/${PRODUCT_ID}`);
      form.product_name.value = p.product_name;
      form.description.value = p.description;
      form.price.value = p.price;
      form.condition.value = p.condition;
      await loadCategories(p.category);
      renderExisting(p.images || []);
    } catch (e) { CC.toast("Could not load listing.", "error"); }
  } else {
    await loadCategories();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("pf-submit");
    const general = document.getElementById("pf-general");
    general.classList.remove("show"); general.textContent = "";
    CC.applyFieldErrors(form, {});
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Saving…';
    try {
      const fd = new FormData(form);
      if (!fileInput.files.length) fd.delete("uploaded_images");
      removedIds.forEach(id => fd.append("remove_image_ids", id));
      if (PRODUCT_ID) {
        await CC.apiFetch(`/products/${PRODUCT_ID}`, { method: "PATCH", body: fd });
        CC.toast("Listing updated.", "success");
        setTimeout(() => window.location.href = `/marketplace/${PRODUCT_ID}/`, 700);
      } else {
        const created = await CC.apiFetch("/products", { method: "POST", body: fd });
        CC.toast("Listing submitted for admin approval!", "success");
        setTimeout(() => window.location.href = `/marketplace/${created.id}/`, 700);
      }
    } catch (err) {
      if (err.data && typeof err.data === "object") CC.applyFieldErrors(form, err.data);
      general.textContent = CC.firstError(err.data); general.classList.add("show");
      btn.disabled = false; btn.innerHTML = PRODUCT_ID ? "Save Changes" : "Submit Listing";
    }
  });
})();
