(function () {
  const TOKEN_KEY = 'blog_token';
  const USER_KEY = 'blog_user';

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function getCachedUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
      return null;
    }
  }

  function setSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  async function api(url, options = {}) {
    const headers = Object.assign({}, options.headers || {});
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, { ...options, headers });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = { message: '服务器响应异常' };
    }

    if (!res.ok) {
      const err = new Error(data.message || '请求失败');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function avatarUrl(user) {
    if (!user || !user.avatar) return '/uploads/avatars/default.svg';
    return user.avatar;
  }

  function ensureDropdownShell() {
    document.querySelectorAll('[data-auth-user]').forEach((wrap) => {
      if (wrap.querySelector('.user-dropdown')) return;
      wrap.classList.add('user-menu');
      wrap.innerHTML = `
        <button type="button" class="user-chip" data-user-chip aria-haspopup="true">
          <img data-user-avatar src="/uploads/avatars/default.svg" alt="" width="32" height="32" />
          <span data-user-nickname>用户</span>
          <span class="msg-badge chip-badge" data-msg-badge hidden>0</span>
        </button>
        <div class="user-dropdown" data-user-dropdown>
          <div class="ud-head">
            <img data-user-avatar src="/uploads/avatars/default.svg" alt="" />
            <div class="name" data-user-nickname>用户</div>
            <div class="uname" data-user-username>@user</div>
          </div>
          <div class="ud-stats">
            <a data-stat-following href="#"><strong>0</strong><span>关注</span></a>
            <a data-stat-followers href="#"><strong>0</strong><span>粉丝</span></a>
            <a data-stat-articles href="#"><strong>0</strong><span>文章</span></a>
          </div>
          <ul class="ud-list">
            <li><a data-link-profile href="user.html">个人中心 <span class="chev">›</span></a></li>
            <li>
              <a href="messages.html" data-msg-link>
                <span class="ud-label">私信 <span class="msg-badge" data-msg-badge hidden>0</span></span>
                <span class="chev">›</span>
              </a>
            </li>
            <li><a data-link-my-articles href="user.html">我的文章 <span class="chev">›</span></a></li>
            <li><a href="settings.html">账号设置 <span class="chev">›</span></a></li>
          </ul>
          <div class="ud-foot">
            <ul class="ud-list">
              <li><button type="button" data-logout>退出登录 <span class="chev">›</span></button></li>
            </ul>
          </div>
        </div>
      `;
    });
  }

  function paintUnread(count) {
    const n = Number(count) || 0;
    document.querySelectorAll('[data-msg-badge]').forEach((el) => {
      if (n > 0) {
        el.hidden = false;
        el.textContent = n > 99 ? '99+' : String(n);
      } else {
        el.hidden = true;
        el.textContent = '0';
      }
    });
  }

  async function refreshUnread() {
    if (!getToken()) {
      paintUnread(0);
      return 0;
    }
    try {
      const data = await api('/api/messages/unread-count');
      paintUnread(data.unread || 0);
      return data.unread || 0;
    } catch {
      return 0;
    }
  }

  async function fillDropdownStats(user) {
    if (!user) return;
    try {
      const data = await api(`/api/users/${user.id}/card`);
      document.querySelectorAll('[data-stat-following] strong').forEach((el) => {
        el.textContent = data.counts?.following ?? 0;
      });
      document.querySelectorAll('[data-stat-followers] strong').forEach((el) => {
        el.textContent = data.counts?.followers ?? 0;
      });
      document.querySelectorAll('[data-stat-articles] strong').forEach((el) => {
        el.textContent = data.articleCount ?? 0;
      });
      document.querySelectorAll('[data-stat-following]').forEach((a) => {
        a.href = `user.html?id=${encodeURIComponent(user.id)}&tab=following`;
      });
      document.querySelectorAll('[data-stat-followers]').forEach((a) => {
        a.href = `user.html?id=${encodeURIComponent(user.id)}&tab=followers`;
      });
      document.querySelectorAll('[data-stat-articles], [data-link-profile], [data-link-my-articles]').forEach((a) => {
        if (a.hasAttribute('data-stat-articles') || a.hasAttribute('data-link-my-articles')) {
          a.href = `user.html?id=${encodeURIComponent(user.id)}&tab=published`;
        } else {
          a.href = `user.html?id=${encodeURIComponent(user.id)}`;
        }
      });
      await refreshUnread();
    } catch {
      /* ignore */
    }
  }

  function renderNavUser(user) {
    ensureDropdownShell();
    const loggedIn = !!user;
    document.querySelectorAll('[data-auth-guest]').forEach((el) => {
      el.hidden = loggedIn;
      el.setAttribute('aria-hidden', loggedIn ? 'true' : 'false');
    });
    document.querySelectorAll('[data-auth-user]').forEach((el) => {
      el.hidden = !loggedIn;
      el.setAttribute('aria-hidden', loggedIn ? 'false' : 'true');
    });

    // 未登录时移除独立登出按钮区（若仍有旧按钮）
    document.querySelectorAll('.logout-btn[data-logout]').forEach((btn) => {
      if (!btn.closest('[data-auth-user]')) btn.hidden = loggedIn;
    });

    if (!user) return;

    document.querySelectorAll('[data-user-nickname]').forEach((el) => {
      el.textContent = user.nickname || user.username;
    });
    document.querySelectorAll('[data-user-username]').forEach((el) => {
      el.textContent = '@' + user.username;
    });
    document.querySelectorAll('[data-user-avatar]').forEach((img) => {
      img.src = avatarUrl(user);
      img.alt = `${user.nickname || user.username} 的头像`;
    });
    fillDropdownStats(user);
  }

  let unreadTimer = null;

  async function refreshUser() {
    const token = getToken();
    if (!token) {
      renderNavUser(null);
      paintUnread(0);
      if (unreadTimer) {
        clearInterval(unreadTimer);
        unreadTimer = null;
      }
      return null;
    }
    try {
      const data = await api('/api/auth/me');
      setSession(token, data.user);
      renderNavUser(data.user);
      if (!unreadTimer) {
        unreadTimer = setInterval(refreshUnread, 15000);
      }
      return data.user;
    } catch {
      clearSession();
      renderNavUser(null);
      paintUnread(0);
      return null;
    }
  }

  function requireAuthPage() {
    if (!getToken()) {
      location.href = 'login.html';
      return false;
    }
    return true;
  }

  let navBound = false;

  function initAuthNav() {
    ensureDropdownShell();
    const cached = getCachedUser();
    if (cached && getToken()) renderNavUser(cached);
    else renderNavUser(null);
    refreshUser();

    if (navBound) return;
    navBound = true;
    document.addEventListener('click', (e) => {
      const logout = e.target.closest('[data-logout]');
      if (logout) {
        e.preventDefault();
        clearSession();
        location.href = 'index.html';
      }

      const chip = e.target.closest('[data-user-chip]');
      if (chip) {
        e.preventDefault();
        const menu = chip.closest('[data-auth-user]');
        const dd = menu?.querySelector('[data-user-dropdown]');
        dd?.classList.toggle('is-open');
        return;
      }

      if (!e.target.closest('[data-auth-user]')) {
        document.querySelectorAll('[data-user-dropdown]').forEach((dd) => dd.classList.remove('is-open'));
      }
    });
  }

  window.BlogAuth = {
    api,
    getToken,
    getCachedUser,
    setSession,
    clearSession,
    refreshUser,
    requireAuthPage,
    initAuthNav,
    renderNavUser,
    avatarUrl,
    refreshUnread
  };

  document.addEventListener('DOMContentLoaded', initAuthNav);
})();
