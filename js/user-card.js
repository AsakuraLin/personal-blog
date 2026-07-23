(function () {
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function initUserCards() {
    let card = document.querySelector('.user-hover-card');
    if (!card) {
      card = document.createElement('div');
      card.className = 'user-hover-card';
      card.hidden = true;
      document.body.appendChild(card);
    }

    let hideTimer = null;
    let currentId = null;

    function scheduleHide() {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        card.hidden = true;
        currentId = null;
      }, 220);
    }

    async function showFor(userId, anchor) {
      clearTimeout(hideTimer);
      currentId = userId;
      const rect = anchor.getBoundingClientRect();
      card.hidden = false;
      card.style.left = Math.min(window.innerWidth - 280, Math.max(8, rect.left)) + 'px';
      card.style.top = Math.min(window.innerHeight - 220, rect.bottom + 8) + 'px';
      card.innerHTML = '<div style="padding:0.5rem;color:var(--ink-faint)">加载中…</div>';

      try {
        const headers = {};
        const token = BlogAuth.getToken();
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(`/api/users/${encodeURIComponent(userId)}/card`, { headers });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || '加载失败');
        if (currentId !== userId) return;

        const u = data.user;
        const me = BlogAuth.getCachedUser();
        const isSelf = data.isSelf || (me && me.id === u.id);
        card.innerHTML = `
          <div class="uhc-top">
            <img src="${escapeHtml(BlogAuth.avatarUrl(u))}" alt="" />
            <div>
              <strong>${escapeHtml(u.nickname || u.username)}</strong>
              <div style="font-size:0.78rem;color:var(--ink-faint)">@${escapeHtml(u.username)}</div>
            </div>
          </div>
          <div class="ud-stats" style="border:none;padding:0.25rem 0 0.5rem">
            <div><strong>${data.counts.following}</strong><span>关注</span></div>
            <div><strong>${data.counts.followers}</strong><span>粉丝</span></div>
            <div><strong>${data.articleCount}</strong><span>文章</span></div>
          </div>
          <div class="uhc-actions">
            <a class="btn btn-ghost" href="user.html?id=${encodeURIComponent(u.id)}">个人中心</a>
            ${
              isSelf
                ? `<a class="btn btn-ghost" href="messages.html">私信</a>`
                : `<button type="button" class="btn ${data.following ? 'btn-ghost' : 'btn-primary'}" data-card-follow="${u.id}">${
                    data.following ? '已关注' : '关注'
                  }</button>
                   <a class="btn btn-ghost" href="messages.html?to=${encodeURIComponent(u.id)}">私信</a>`
            }
          </div>
        `;
      } catch (err) {
        card.innerHTML = `<div style="padding:0.5rem">${escapeHtml(err.message)}</div>`;
      }
    }

    document.addEventListener('mouseover', (e) => {
      const el = e.target.closest('[data-user-card]');
      if (!el) return;
      showFor(el.dataset.userCard, el);
    });

    document.addEventListener('mouseout', (e) => {
      const el = e.target.closest('[data-user-card]');
      if (!el) return;
      const to = e.relatedTarget;
      if (to && (card.contains(to) || to.closest?.('[data-user-card]'))) return;
      scheduleHide();
    });

    card.addEventListener('mouseenter', () => clearTimeout(hideTimer));
    card.addEventListener('mouseleave', scheduleHide);

    card.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-card-follow]');
      if (!btn) return;
      if (!BlogAuth.getToken()) {
        location.href = 'login.html';
        return;
      }
      try {
        const data = await BlogAuth.api(`/api/users/${btn.dataset.cardFollow}/follow`, {
          method: 'POST'
        });
        btn.textContent = data.following ? '已关注' : '关注';
        btn.className = `btn ${data.following ? 'btn-ghost' : 'btn-primary'}`;
      } catch (err) {
        alert(err.message);
      }
    });
  }

  document.addEventListener('DOMContentLoaded', initUserCards);
})();
