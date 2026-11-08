(async () => {
  const form = document.getElementById("rental-form");
  const categorySelect = document.getElementById("rf-category");
  const drop = document.getElementById("rf-drop");
  const fileInput = document.getElementById("rf-images");
  const fname = document.getElementById("rf-fname");
  const preview = document.getElementById("rf-preview");
  const existing = document.getElementById("rf-existing");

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
    const files = Array.from(fileInput.files).slice(0, 5);
    fname.textContent = files.length ? `${files.length} file(s) selected` : "";
    files.forEach(f => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = document.createElement("img");
        img.src = ev.target.result;
        img.style.cssText = "width:64px;height:64px;object-fit:cover;border-radius:10px";
        preview.appendChild(img);
      };
      reader.readAsDataURL(f);
    });
  }

  if (RENTAL_ID) {
    try {
      const r = await CC.apiFetch(`/rentals/${RENTAL_ID}`);
      form.item_name.value = r.item_name;
      form.description.value = r.description;
      form.rent_price.value = r.rent_price;
      form.deposit.value = r.deposit;
      form.available_from.value = r.available_from;
      form.available_until.value = r.available_until;
      await loadCategories(r.category);
      if (r.images && r.images.length) {
        existing.innerHTML = "<div class='w-full muted' style='font-size:12px'>Current photos:</div>" +
          r.images.map(im => `<img src="${im.image}" style="width:64px;height:64px;object-fit:cover;border-radius:10px">`).join("");
      }
    } catch (e) { CC.toast("Could not load listing.", "error"); }
  } else {
    await loadCategories();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("rf-submit");
    const general = document.getElementById("rf-general");
    general.classList.remove("show"); general.textContent = "";
    CC.applyFieldErrors(form, {});
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Saving…';
    try {
      let body;
      if (fileInput.files.length) {
        body = new FormData(form);
      } else {
        body = Object.fromEntries(new FormData(form).entries());
        delete body.uploaded_images;
      }
      if (RENTAL_ID) {
        await CC.apiFetch(`/rentals/${RENTAL_ID}`, { method: "PATCH", body });
        CC.toast("Listing updated.", "success");
        setTimeout(() => window.location.href = `/rentals/${RENTAL_ID}/`, 700);
      } else {
        const created = await CC.apiFetch("/rentals", { method: "POST", body });
        CC.toast("Rental listing submitted for approval!", "success");
        setTimeout(() => window.location.href = `/rentals/${created.id}/`, 700);
      }
    } catch (err) {
      if (err.data && typeof err.data === "object") CC.applyFieldErrors(form, err.data);
      general.textContent = CC.firstError(err.data); general.classList.add("show");
      btn.disabled = false; btn.innerHTML = RENTAL_ID ? "Save Changes" : "Submit Listing";
    }
  });
})();
