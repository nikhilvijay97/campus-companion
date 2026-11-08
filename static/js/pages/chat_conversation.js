(async () => {
  const bodyEl = document.getElementById("chat-body");
  const headerEl = document.getElementById("chat-header");
  const sideEl = document.getElementById("chat-list-side");
  const form = document.getElementById("chat-form");
  const textInput = document.getElementById("chat-text");
  const imageInput = document.getElementById("chat-image");
  let me, lastCount = -1;

  try { me = await CC.apiFetch("/profile"); } catch (e) { CC.toast("Could not load your profile.", "error"); return; }

  async function loadSidebar() {
    try {
      const messages = await CC.apiFetch("/messages");
      const convos = new Map();
      messages.forEach(m => {
        const otherId = m.sender === me.id ? m.receiver : m.sender;
        const otherName = m.sender === me.id ? m.receiver_name : m.sender_name;
        if (!convos.has(otherId)) convos.set(otherId, { id: otherId, name: otherName, last: m });
        const c = convos.get(otherId);
        if (new Date(m.timestamp) >= new Date(c.last.timestamp)) c.last = m;
        if (otherName) c.name = otherName;
      });
      const list = Array.from(convos.values()).sort((a, b) => new Date(b.last.timestamp) - new Date(a.last.timestamp));
      sideEl.innerHTML = list.length ? list.map(c => `
        <a href="/chat/${c.id}/" class="chat-list-item ${c.id === OTHER_ID ? "active" : ""}">
          <div class="avatar">${(c.name || "?")[0].toUpperCase()}</div>
          <div class="grow" style="min-width:0"><div class="name">${CC.escapeHtml(c.name || "Student")}</div><div class="preview">${CC.escapeHtml(c.last.message || "📷 Photo")}</div></div>
        </a>`).join("") : `<div class="card-pad muted" style="font-size:13px">No conversations yet.</div>`;

      const other = list.find(c => c.id === OTHER_ID);
      headerEl.innerHTML = `<div class="avatar">${(other?.name || "?")[0]?.toUpperCase() || "?"}</div><strong>${CC.escapeHtml(other?.name || "Student")}</strong>`;
    } catch (e) { /* silent */ }
  }

  async function loadMessages(scrollToBottom = true) {
    try {
      const messages = await CC.apiFetch("/messages" + CC.qs({ with: OTHER_ID }));
      if (messages.length === lastCount) return;
      lastCount = messages.length;
      if (!messages.length) {
        bodyEl.innerHTML = CC.emptyState("💬", "No messages yet", "Say hello and start the conversation!");
        return;
      }
      bodyEl.innerHTML = messages.map(m => `
        <div class="bubble ${m.sender === me.id ? "mine" : "theirs"}">
          ${m.image ? `<img src="${m.image}" style="max-width:200px;border-radius:10px;display:block;margin-bottom:${m.message ? "6px" : "0"}">` : ""}
          ${m.message ? CC.escapeHtml(m.message) : ""}
          <span class="t">${new Date(m.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
        </div>`).join("");
      if (scrollToBottom) bodyEl.scrollTop = bodyEl.scrollHeight;
    } catch (e) {
      bodyEl.innerHTML = CC.emptyState("⚠️", "Couldn't load conversation", CC.firstError(e.data));
    }
  }

  document.getElementById("chat-attach").addEventListener("click", () => imageInput.click());

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = textInput.value.trim();
    const file = imageInput.files[0];
    if (!text && !file) return;
    const fd = new FormData();
    fd.append("receiver", OTHER_ID);
    if (text) fd.append("message", text);
    if (file) fd.append("image", file);
    textInput.disabled = true;
    try {
      await CC.apiFetch("/send-message", { method: "POST", body: fd });
      textInput.value = ""; imageInput.value = "";
      lastCount = -1;
      await loadMessages();
    } catch (err) { CC.toast(CC.firstError(err.data), "error"); }
    textInput.disabled = false; textInput.focus();
  });

  await loadSidebar();
  await loadMessages();
  setInterval(() => loadMessages(false), 4000);
})();
