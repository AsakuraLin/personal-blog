(function () {
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function initMessages() {
    if (!BlogAuth.requireAuthPage()) return;
    await BlogAuth.refreshUser();

    const root = document.querySelector('[data-messages-root]');
    if (!root) return;

    const to = new URLSearchParams(location.search).get('to');
    let activeId = to || null;
    let conversations = [];

    async function loadConversations() {
      const data = await BlogAuth.api('/api/messages/conversations');
      conversations = data.conversations || [];
      if (!activeId && conversations[0]?.user) activeId = conversations[0].user.id;
    }

    async function render() {
      await loadConversations();
      root.innerHTML = `
        <div class="messages-layout">
          <aside class="msg-side">
            <h2>私信</h2>
            <div data-conv-list></div>
          </aside>
          <section class="msg-main" data-msg-main>
            <div class="skill-empty-state" style="margin:2rem">选择左侧会话，或从用户主页点「私信他」</div>
          </section>
        </div>
      `;

      const list = root.querySelector('[data-conv-list]');
      if (!conversations.length && !activeId) {
        list.innerHTML = '<div class="skill-empty-state" style="padding:1rem">暂无会话</div>';
      } else {
        const items = conversations.map((c) => {
          const u = c.user || { id: '', nickname: '未知', username: '', avatar: '' };
          return `
            <button type="button" class="msg-conv ${u.id === activeId ? 'active' : ''}" data-open-conv="${u.id}">
              <img src="${escapeHtml(BlogAuth.avatarUrl(u))}" alt="" />
              <div>
                <div><strong>${escapeHtml(u.nickname || u.username || '用户')}</strong>
                  ${c.unread ? `<span style="color:var(--accent);font-size:0.75rem"> ${c.unread}</span>` : ''}
                </div>
                <div class="preview">${escapeHtml(c.lastMessage?.content || '')}</div>
              </div>
            </button>`;
        });
        if (activeId && !conversations.some((c) => c.user?.id === activeId)) {
          items.unshift(`
            <button type="button" class="msg-conv active" data-open-conv="${activeId}">
              <img src="/uploads/avatars/default.svg" alt="" />
              <div><strong>新会话</strong><div class="preview">开始聊天</div></div>
            </button>`);
        }
        list.innerHTML = items.join('');
      }

      if (activeId) await openThread(activeId);
    }

    async function openThread(userId) {
      activeId = userId;
      const main = root.querySelector('[data-msg-main]');
      try {
        const data = await BlogAuth.api(`/api/messages/with/${encodeURIComponent(userId)}`);
        const u = data.user;
        main.innerHTML = `
          <div class="msg-main-head">
            与 <a href="user.html?id=${encodeURIComponent(u.id)}">${escapeHtml(u.nickname || u.username)}</a> 的对话
          </div>
          <div class="msg-thread" data-thread></div>
          <form class="msg-compose" data-compose>
            <input type="text" maxlength="1000" placeholder="输入消息…" required data-msg-input />
            <button class="btn btn-primary" type="submit">发送</button>
          </form>
        `;
        const thread = main.querySelector('[data-thread]');
        const me = BlogAuth.getCachedUser();
        thread.innerHTML = (data.messages || [])
          .map((m) => {
            const mine = m.fromId === me?.id;
            return `<div class="msg-bubble ${mine ? 'mine' : 'theirs'}">${escapeHtml(m.content)}</div>`;
          })
          .join('');
        thread.scrollTop = thread.scrollHeight;
        if (window.BlogAuth?.refreshUnread) BlogAuth.refreshUnread();

        main.querySelector('[data-compose]').addEventListener('submit', async (e) => {
          e.preventDefault();
          const input = main.querySelector('[data-msg-input]');
          const content = input.value.trim();
          if (!content) return;
          try {
            await BlogAuth.api('/api/messages', {
              method: 'POST',
              body: JSON.stringify({ toId: userId, content })
            });
            input.value = '';
            await openThread(userId);
            await loadConversations();
            // refresh side list active state
            root.querySelectorAll('.msg-conv').forEach((btn) => {
              btn.classList.toggle('active', btn.dataset.openConv === userId);
            });
          } catch (err) {
            alert(err.message);
          }
        });
      } catch (err) {
        main.innerHTML = `<div class="skill-empty-state" style="margin:2rem">${escapeHtml(err.message)}</div>`;
      }
    }

    root.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-open-conv]');
      if (!btn) return;
      openThread(btn.dataset.openConv);
      root.querySelectorAll('.msg-conv').forEach((el) => {
        el.classList.toggle('active', el === btn);
      });
    });

    await render();
  }

  document.addEventListener('DOMContentLoaded', initMessages);
})();
