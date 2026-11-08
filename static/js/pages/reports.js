(() => {
  const form = document.getElementById("report-form-page");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("rp-submit");
    const general = document.getElementById("rp-general");
    general.classList.remove("show"); general.textContent = "";
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Submitting…';
    try {
      const payload = Object.fromEntries(new FormData(form).entries());
      // Drop empty optional targets, but only numbers are sent for real ones.
      ["product", "resource", "reported_user"].forEach((key) => {
        if (!payload[key]) delete payload[key];
      });
      if (!payload.product && !payload.resource && !payload.reported_user) {
        general.textContent = "Choose a product, resource, or user to report.";
        general.classList.add("show");
        btn.disabled = false; btn.innerHTML = "Submit Report";
        return;
      }
      await CC.apiFetch("/reports", { method: "POST", body: payload });
      CC.toast("Report submitted. Our team will review it shortly.", "success");
      setTimeout(() => window.location.href = "/reports/history/", 900);
    } catch (err) {
      if (err.data && typeof err.data === "object") CC.applyFieldErrors(form, err.data);
      general.textContent = CC.firstError(err.data); general.classList.add("show");
      btn.disabled = false; btn.innerHTML = "Submit Report";
    }
  });
})();
