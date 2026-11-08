(() => {
  const form = document.getElementById("resource-form");
  const typeInput = document.getElementById("rf-type");
  const tabs = document.querySelectorAll("#type-tabs .tab-btn");
  const qpFields = document.getElementById("qp-fields");
  const dupWarning = document.getElementById("dup-warning");
  const submitBtn = document.getElementById("rf-submit");

  const deptSelect = document.getElementById("rf-department");
  const semSelect = document.getElementById("rf-semester");
  const subSelect = document.getElementById("rf-subject");
  const examType = document.getElementById("rf-examtype");
  const examYear = document.getElementById("rf-examyear");

  const drop = document.getElementById("rf-drop");
  const fileInput = document.getElementById("rf-file");
  const fname = document.getElementById("rf-fname");

  let isDuplicate = false;

  tabs.forEach(t => t.addEventListener("click", () => {
    tabs.forEach(x => x.classList.remove("active"));
    t.classList.add("active");
    typeInput.value = t.dataset.type;
    const isQP = t.dataset.type === "QUESTION_PAPER";
    qpFields.style.display = isQP ? "grid" : "none";
    examType.required = isQP; examYear.required = isQP;
    dupWarning.classList.add("hidden"); isDuplicate = false; submitBtn.disabled = false;
    if (isQP) runDuplicateCheck();
  }));

  drop.addEventListener("click", () => fileInput.click());
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("drag"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("drag"));
  drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("drag"); fileInput.files = e.dataTransfer.files; showFname(); });
  fileInput.addEventListener("change", showFname);
  function showFname() { fname.textContent = fileInput.files[0] ? fileInput.files[0].name : ""; }

  async function loadDepartments() {
    const data = await CC.apiFetch("/departments");
    const list = data.results || data;
    deptSelect.innerHTML = '<option value="">Select</option>' + list.map(d => `<option value="${d.id}">${CC.escapeHtml(d.department_name)}</option>`).join("");
  }
  deptSelect.addEventListener("change", async () => {
    subSelect.innerHTML = '<option value="">Select semester first</option>';
    if (!deptSelect.value) { semSelect.innerHTML = '<option value="">Select department first</option>'; return; }
    semSelect.innerHTML = '<option>Loading…</option>';
    const data = await CC.apiFetch("/semesters" + CC.qs({ department: deptSelect.value }));
    const list = data.results || data;
    semSelect.innerHTML = '<option value="">Select semester</option>' + list.map(s => `<option value="${s.id}">${CC.escapeHtml(s.semester_name)}</option>`).join("");
  });
  semSelect.addEventListener("change", async () => {
    if (!semSelect.value) { subSelect.innerHTML = '<option value="">Select semester first</option>'; return; }
    subSelect.innerHTML = '<option>Loading…</option>';
    const data = await CC.apiFetch("/subjects" + CC.qs({ semester: semSelect.value }));
    const list = data.results || data;
    subSelect.innerHTML = '<option value="">Select subject</option>' + list.map(s => `<option value="${s.id}">${CC.escapeHtml(s.subject_name)}</option>`).join("");
    runDuplicateCheck();
  });
  subSelect.addEventListener("change", runDuplicateCheck);
  examType.addEventListener("change", runDuplicateCheck);
  examYear.addEventListener("input", CC.debounce(runDuplicateCheck, 500));

  async function runDuplicateCheck() {
    if (typeInput.value !== "QUESTION_PAPER") { dupWarning.classList.add("hidden"); isDuplicate = false; submitBtn.disabled = false; return; }
    const { value: department } = deptSelect;
    const { value: semester } = semSelect;
    const { value: subject } = subSelect;
    if (!department || !semester || !subject || !examType.value || !examYear.value) {
      dupWarning.classList.add("hidden"); isDuplicate = false; submitBtn.disabled = false; return;
    }
    try {
      await CC.apiFetch("/resources/duplicate-check", {
        method: "POST",
        body: { department, semester, subject, exam_type: examType.value, exam_year: examYear.value },
      });
      dupWarning.classList.add("hidden"); isDuplicate = false; submitBtn.disabled = false;
    } catch (err) {
      if (err.status === 409) {
        dupWarning.classList.remove("hidden"); isDuplicate = true; submitBtn.disabled = true;
      } else {
        dupWarning.classList.add("hidden"); isDuplicate = false; submitBtn.disabled = false;
      }
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isDuplicate) { CC.toast("This question paper already exists.", "error"); return; }
    const general = document.getElementById("rf-general");
    general.classList.remove("show"); general.textContent = "";
    if (!fileInput.files.length) {
      general.textContent = "Please choose a file to upload."; general.classList.add("show");
      return;
    }
    CC.applyFieldErrors(form, {});
    submitBtn.disabled = true; submitBtn.innerHTML = '<span class="spinner"></span> Uploading…';
    try {
      const fd = new FormData(form);
      await CC.apiFetch("/upload-resource", { method: "POST", body: fd });
      CC.toast("Resource submitted for admin approval! Points will be credited once approved.", "success", 6000);
      setTimeout(() => window.location.href = "/community/", 1000);
    } catch (err) {
      if (err.status === 409) {
        dupWarning.classList.remove("hidden");
        general.textContent = "This question paper already exists."; general.classList.add("show");
      } else if (err.data && typeof err.data === "object") {
        CC.applyFieldErrors(form, err.data);
        general.textContent = CC.firstError(err.data); general.classList.add("show");
      } else {
        general.textContent = "Upload failed. Please try again."; general.classList.add("show");
      }
      submitBtn.disabled = false; submitBtn.innerHTML = "Submit for Approval";
    }
  });

  loadDepartments();
})();
