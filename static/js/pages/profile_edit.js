(async () => {
  const form = document.getElementById("edit-profile-form");
  const deptSelect = document.getElementById("edit-department");
  const semSelect = document.getElementById("edit-semester");
  const avatarPreview = document.getElementById("edit-avatar-preview");
  let profile;

  async function loadDepartments(selected) {
    const data = await CC.apiFetch("/departments");
    const list = data.results || data;
    deptSelect.innerHTML = list.map(d => `<option value="${d.id}" ${d.id === selected ? "selected" : ""}>${CC.escapeHtml(d.department_name)}</option>`).join("");
  }
  async function loadSemesters(deptId, selected) {
    const data = await CC.apiFetch("/semesters" + CC.qs({ department: deptId }));
    const list = data.results || data;
    semSelect.innerHTML = list.map(s => `<option value="${s.id}" ${s.id === selected ? "selected" : ""}>${CC.escapeHtml(s.semester_name)}</option>`).join("");
  }

  try {
    profile = await CC.apiFetch("/profile");
    form.full_name.value = profile.full_name || "";
    form.phone_number.value = profile.phone_number || "";
    form.querySelectorAll('input[disabled]')[0].value = profile.admission_number;
    form.querySelectorAll('input[disabled]')[1].value = profile.college_email;
    avatarPreview.innerHTML = profile.profile_photo ? `<img src="${profile.profile_photo}">` : (profile.full_name || "?")[0].toUpperCase();
    await loadDepartments(profile.department);
    if (profile.department) await loadSemesters(profile.department, profile.semester);
  } catch (e) { CC.toast("Could not load profile.", "error"); }

  deptSelect.addEventListener("change", () => loadSemesters(deptSelect.value));

  form.querySelector('[name="profile_photo"]').addEventListener("change", (e) => {
    const f = e.target.files[0];
    if (f) {
      const reader = new FileReader();
      reader.onload = (ev) => avatarPreview.innerHTML = `<img src="${ev.target.result}">`;
      reader.readAsDataURL(f);
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("edit-btn");
    const general = document.getElementById("edit-general");
    general.classList.remove("show"); general.textContent = "";
    CC.applyFieldErrors(form, {});
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Saving…';
    try {
      const fd = new FormData(form);
      const photoInput = form.querySelector('[name="profile_photo"]');
      if (photoInput && !photoInput.files.length) fd.delete("profile_photo");
      await CC.apiFetch("/profile", { method: "PATCH", body: fd });
      CC.toast("Profile updated successfully.", "success");
      setTimeout(() => window.location.href = "/profile/", 700);
    } catch (err) {
      if (err.data && typeof err.data === "object") CC.applyFieldErrors(form, err.data);
      general.textContent = CC.firstError(err.data); general.classList.add("show");
      btn.disabled = false; btn.innerHTML = "Save Changes";
    }
  });
})();
