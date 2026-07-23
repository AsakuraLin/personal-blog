(function () {
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function qs(name) {
    return new URLSearchParams(location.search).get(name);
  }

  function articleListHtml(list, { canDelete = false } = {}) {
    if (!list?.length) return '<div class="skill-empty-state">暂无内容</div>';
    return `<div class="profile-article-list">${list
      .map((a) => {
        const isPhoto = a.type === 'photo';
        const thumb =
          isPhoto && a.images?.[0]
            ? `<img class="profile-thumb" src="${escapeHtml(a.images[0])}" alt="" />`
            : '';
        return `
      <div class="profile-article-row ${isPhoto ? 'is-photo' : ''}">
        <a href="article.html?id=${encodeURIComponent(a.id)}">
          ${thumb}
          <div>
            <h3>${escapeHtml(a.title)} ${isPhoto ? '<span class="type-pill">照片</span>' : ''}</h3>
            <p>${escapeHtml(a.excerpt || '')}</p>
          </div>
        </a>
        ${
          canDelete
            ? `<button type="button" class="btn btn-ghost btn-small profile-delete-btn" data-delete-article="${escapeHtml(a.id)}">删除</button>`
            : ''
        }
      </div>`;
      })
      .join('')}</div>`;
  }

  async function initProfile() {
    const root = document.querySelector('[data-profile-root]');
    if (!root) return;

    const me = await BlogAuth.refreshUser();
    const id = qs('id') || me?.id;
    if (!id) {
      location.href = 'login.html';
      return;
    }

    let profile;
    try {
      profile = await BlogAuth.api(`/api/users/${encodeURIComponent(id)}/profile`);
    } catch (err) {
      root.innerHTML = `<div class="empty-state"><p>${escapeHtml(err.message)}</p></div>`;
      return;
    }

    try {
      const [aboutRes, skillsRes] = await Promise.all([
        fetch(`/api/about?userId=${encodeURIComponent(id)}`).then((r) => r.json()),
        fetch(`/api/skills?userId=${encodeURIComponent(id)}`).then((r) => r.json())
      ]);
      profile.about = aboutRes.about || null;
      profile.skills = Array.isArray(skillsRes.skills) ? skillsRes.skills : [];
    } catch {
      profile.about = null;
      profile.skills = [];
    }

    document.title = `${profile.user.nickname || profile.user.username} · 个人中心`;
    let tab = qs('tab') || 'published';
    if (['following', 'followers'].includes(tab)) {
      // 先渲染再弹列表
    }

    let activeFolderId = profile.folders[0]?.id || null;

    function blogIntroHtml() {
      const a = profile.about || {};
      const paras = (a.paragraphs || []).filter(Boolean);
      const skills = profile.skills || [];
      const aboutBlock = paras.length || a.tagline
        ? `<div class="profile-blog-about">
            ${a.tagline ? `<p class="profile-tagline">${escapeHtml(a.tagline)}</p>` : ''}
            ${paras.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
          </div>`
        : '<p class="skill-empty-hint">暂无个人简介</p>';
      const skillsBlock = skills.length
        ? `<div class="profile-blog-skills">${skills
            .map(
              (s) => `
            <div class="profile-skill-group">
              <strong>${escapeHtml(s.title)}</strong>
              <div class="skill-tags">${(s.tags || [])
                .map((t) => `<span class="tag">${escapeHtml(t)}</span>`)
                .join('')}</div>
            </div>`
            )
            .join('')}</div>`
        : '<p class="skill-empty-hint">暂无技能栈</p>';
      return `
        <div class="profile-blog-card">
          <div class="profile-blog-col">
            <h3>个人简介</h3>
            ${aboutBlock}
            ${
              profile.isSelf
                ? '<a class="btn btn-ghost btn-small" href="index.html#about">去首页编辑简介</a>'
                : ''
            }
          </div>
          <div class="profile-blog-col">
            <h3>技能栈</h3>
            ${skillsBlock}
            ${
              profile.isSelf
                ? '<a class="btn btn-ghost btn-small" href="index.html#skills">去首页编辑技能</a>'
                : ''
            }
          </div>
        </div>`;
    }

    function render() {
      const u = profile.user;
      const followLabel = profile.following ? '取消关注' : '关注';
      root.innerHTML = `
        <div class="profile-hero">
          <img src="${escapeHtml(BlogAuth.avatarUrl(u))}" alt="" />
          <div class="info">
            <h1>${escapeHtml(u.nickname || u.username)}</h1>
            <div class="uname">@${escapeHtml(u.username)}</div>
            <div class="profile-stats">
              <button type="button" data-open-follows="following"><strong>${profile.counts.following}</strong>关注</button>
              <button type="button" data-open-follows="followers"><strong>${profile.counts.followers}</strong>粉丝</button>
              <span><strong>${profile.published.length}</strong>内容</span>
            </div>
          </div>
          <div class="profile-actions">
            ${
              profile.isSelf
                ? `<a class="btn btn-ghost" href="settings.html">编辑资料</a>
                   <a class="btn btn-ghost" href="index.html#about">编辑博客主页</a>
                   <a class="btn btn-ghost" href="messages.html">我的私信</a>`
                : `<button type="button" class="btn ${profile.following ? 'btn-ghost' : 'btn-primary'}" data-toggle-follow>${followLabel}</button>
                   <a class="btn btn-ghost" href="messages.html?to=${encodeURIComponent(u.id)}">私信他</a>`
            }
          </div>
        </div>
        ${blogIntroHtml()}
        <div class="profile-tabs">
          <button type="button" data-tab="published" class="${tab === 'published' ? 'active' : ''}">发布的内容</button>
          <button type="button" data-tab="favorites" class="${tab === 'favorites' ? 'active' : ''}">收藏</button>
          <button type="button" data-tab="liked" class="${tab === 'liked' ? 'active' : ''}">点赞</button>
          ${profile.isSelf ? `<button type="button" data-tab="recent" class="${tab === 'recent' ? 'active' : ''}">最近看过</button>` : ''}
        </div>
        <div class="profile-panel" data-panel></div>
        <div class="follows-modal" data-follows-modal hidden>
          <div class="follows-box">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem">
              <h3 data-follows-title>关注</h3>
              <button type="button" class="btn btn-ghost btn-small" data-close-follows>关闭</button>
            </div>
            <div data-follows-list></div>
          </div>
        </div>
      `;
      renderPanel();
    }

    function renderPanel() {
      const panel = root.querySelector('[data-panel]');
      if (!panel) return;

      if (tab === 'published') {
        panel.innerHTML = articleListHtml(profile.published, { canDelete: profile.isSelf });
        return;
      }
      if (tab === 'liked') {
        panel.innerHTML = profile.isSelf
          ? articleListHtml(profile.liked)
          : articleListHtml(profile.liked);
        return;
      }
      if (tab === 'recent') {
        panel.innerHTML = articleListHtml(profile.recent);
        return;
      }
      if (tab === 'favorites') {
        const folders = profile.folders || [];
        if (!folders.length && !profile.isSelf) {
          panel.innerHTML = '<div class="skill-empty-state">该用户暂无公开收藏</div>';
          return;
        }
        const folder = folders.find((f) => f.id === activeFolderId) || folders[0];
        activeFolderId = folder?.id || null;
        panel.innerHTML = `
          <div class="folder-toolbar">
            ${folders
              .map(
                (f) => `
              <button type="button" class="folder-chip ${f.id === activeFolderId ? 'active' : ''}" data-folder="${f.id}">
                ${escapeHtml(f.name)}
                <span class="privacy">${f.isPublic ? '公开' : '隐私'}</span>
              </button>`
              )
              .join('')}
            ${
              profile.isSelf
                ? `<button type="button" class="btn btn-ghost btn-small" data-new-folder>新建收藏夹</button>
                   ${
                     folder
                       ? `<button type="button" class="btn btn-ghost btn-small" data-toggle-privacy>${
                           folder.isPublic ? '设为隐私' : '设为公开'
                         }</button>`
                       : ''
                   }`
                : ''
            }
          </div>
          ${articleListHtml(folder?.articles || profile.favorites)}
        `;
      }
    }

    root.addEventListener('click', async (e) => {
      const tabBtn = e.target.closest('[data-tab]');
      if (tabBtn) {
        tab = tabBtn.dataset.tab;
        render();
        return;
      }

      const delBtn = e.target.closest('[data-delete-article]');
      if (delBtn) {
        e.preventDefault();
        const articleId = delBtn.dataset.deleteArticle;
        if (!confirm('确定删除这篇文章吗？删除后不可恢复。')) return;
        try {
          await BlogAuth.api(`/api/articles/${encodeURIComponent(articleId)}`, {
            method: 'DELETE'
          });
          profile = await BlogAuth.api(`/api/users/${encodeURIComponent(id)}/profile`);
          tab = 'published';
          render();
        } catch (err) {
          alert(err.message || '删除失败');
        }
        return;
      }

      if (e.target.closest('[data-toggle-follow]')) {
        if (!BlogAuth.getToken()) {
          location.href = 'login.html';
          return;
        }
        try {
          const data = await BlogAuth.api(`/api/users/${encodeURIComponent(id)}/follow`, {
            method: 'POST'
          });
          profile.following = data.following;
          profile.counts = data.counts;
          render();
        } catch (err) {
          alert(err.message);
        }
        return;
      }

      const openFollows = e.target.closest('[data-open-follows]');
      if (openFollows) {
        openFollowsModal(openFollows.dataset.openFollows);
        return;
      }
      if (e.target.closest('[data-close-follows]')) {
        root.querySelector('[data-follows-modal]').hidden = true;
        return;
      }

      const folderBtn = e.target.closest('[data-folder]');
      if (folderBtn) {
        activeFolderId = folderBtn.dataset.folder;
        renderPanel();
        return;
      }

      if (e.target.closest('[data-new-folder]')) {
        const name = prompt('收藏夹名称');
        if (!name) return;
        const isPublic = confirm('设为公开收藏夹？确定=公开，取消=隐私');
        try {
          await BlogAuth.api('/api/folders', {
            method: 'POST',
            body: JSON.stringify({ name, isPublic })
          });
          profile = await BlogAuth.api(`/api/users/${encodeURIComponent(id)}/profile`);
          tab = 'favorites';
          render();
        } catch (err) {
          alert(err.message);
        }
        return;
      }

      if (e.target.closest('[data-toggle-privacy]')) {
        const folder = profile.folders.find((f) => f.id === activeFolderId);
        if (!folder) return;
        try {
          await BlogAuth.api(`/api/folders/${folder.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ isPublic: !folder.isPublic })
          });
          profile = await BlogAuth.api(`/api/users/${encodeURIComponent(id)}/profile`);
          tab = 'favorites';
          render();
        } catch (err) {
          alert(err.message);
        }
      }
    });

    async function openFollowsModal(type) {
      const modal = root.querySelector('[data-follows-modal]');
      const title = root.querySelector('[data-follows-title]');
      const list = root.querySelector('[data-follows-list]');
      title.textContent = type === 'followers' ? '粉丝' : '关注';
      list.innerHTML = '加载中…';
      modal.hidden = false;
      try {
        const data = await BlogAuth.api(
          `/api/users/${encodeURIComponent(id)}/follows?type=${type}`
        );
        if (!data.users.length) {
          list.innerHTML = '<div class="skill-empty-state">暂无用户</div>';
          return;
        }
        list.innerHTML = data.users
          .map(
            (u) => `
          <div class="follow-row">
            <a href="user.html?id=${encodeURIComponent(u.id)}"><img src="${escapeHtml(BlogAuth.avatarUrl(u))}" alt="" /></a>
            <div class="meta">
              <a href="user.html?id=${encodeURIComponent(u.id)}"><strong>${escapeHtml(u.nickname || u.username)}</strong></a>
              <div style="font-size:0.78rem;color:var(--ink-faint)">@${escapeHtml(u.username)}</div>
            </div>
            ${
              me && me.id !== u.id
                ? `<button type="button" class="btn btn-ghost btn-small" data-follow-user="${u.id}">${
                    u.following ? '已关注' : '关注'
                  }</button>`
                : ''
            }
          </div>`
          )
          .join('');

        list.onclick = async (ev) => {
          const btn = ev.target.closest('[data-follow-user]');
          if (!btn) return;
          if (!BlogAuth.getToken()) {
            location.href = 'login.html';
            return;
          }
          try {
            const r = await BlogAuth.api(`/api/users/${btn.dataset.followUser}/follow`, {
              method: 'POST'
            });
            btn.textContent = r.following ? '已关注' : '关注';
            profile = await BlogAuth.api(`/api/users/${encodeURIComponent(id)}/profile`);
          } catch (err) {
            alert(err.message);
          }
        };
      } catch (err) {
        list.innerHTML = `<div class="skill-empty-state">${escapeHtml(err.message)}</div>`;
      }
    }

    render();
    if (tab === 'following' || tab === 'followers') {
      openFollowsModal(tab);
      tab = 'published';
      render();
    }
  }

  document.addEventListener('DOMContentLoaded', initProfile);
})();
