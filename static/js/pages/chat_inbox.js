(async () => {
  const listEl = document.getElementById("inbox-list");
  try {
    const [me, messages] = await Promise.all([CC.apiFetch("/profile"), CC.apiFetch("/messages")]);
    const convos = new Map();
    messages.forEach(m => {
      const otherId = m.sender === me.id ? m.receiver : m.sender;
      const otherName = m.sender === me.id ? m.receiver_name : m.sender_name;
      if (!convos.has(otherId)) convos.set(otherId, { id: otherId, name: otherName, last: m, unread: 0 });
      const c = convos.get(otherId);
      if (new Date(m.timestamp) >= new Date(c.last.timestamp)) c.last = m;
      if (otherName) c.name = otherName;
      if (m.receiver === me.id && !m.is_read) c.unread++;
    });
    const list = Array.from(convos.values()).sort((a, b) => new Date(b.last.timestamp) - new Date(a.last.timestamp));

    if (!list.length) {
      listEl.innerHTML = CC.emptyState("💬", "No conversations yet", "Message a seller or rental owner to start chatting.",
        `<a href="/marketplace/" class="btn btn-primary">Browse Marketplace</a>`);
      return;
    }
    listEl.innerHTML = `<ul>${list.map(c => `
      <li>
        <a href="/chat/${c.id}/" class="chat-list-item" style="padding:16px 20px;border-bottom:1px solid #f3f4fb">
          <div class="avatar">${(c.name || "?")[0].toUpperCase()}</div>
          <div class="grow" style="min-width:0">
            <div class="flex-between"><span class="name">${CC.escapeHtml(c.name || "Student")}</span><span class="muted" style="font-size:11px">${CC.timeAgo(c.last.timestamp)}</span></div>
            <div class="preview">${CC.escapeHtml(c.last.message || "📷 Photo")}</div>
          </div>
          ${c.unread ? `<span class="nav-badge">${c.unread}</span>` : ""}
        </a>
      </li>`).join("")}</ul>`;
  } catch (e) {
    listEl.innerHTML = CC.emptyState("⚠️", "Couldn't load messages", CC.firstError(e.data));
  }
})();
