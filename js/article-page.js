(function () {
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function contentToHtml(content) {
    const raw = String(content || '').trim();
    if (!raw) return '<p>（暂无正文）</p>';
    if (/<[a-z][\s\S]*>/i.test(raw)) return raw;
    return raw
      .split(/\n\s*\n/)
      .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
      .join('');
  }

  function formatTime(iso) {
    try {
      const d = new Date(iso);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    } catch {
      return '';
    }
  }

  function buildCommentTree(comments) {
    const roots = [];
    const map = new Map();
    (comments || []).forEach((c) => {
      map.set(c.id, { ...c, children: [] });
    });
    map.forEach((c) => {
      if (c.parentId && map.has(c.parentId)) map.get(c.parentId).children.push(c);
      else roots.push(c);
    });
    return roots;
  }

  async function initArticlePage() {
    const root = document.querySelector('[data-article-detail]');
    if (!root) return;

    const id = new URLSearchParams(location.search).get('id');
    if (!id) {
      root.innerHTML = `<div class="empty-state"><p>未指定文章。</p><a class="btn btn-primary" href="articles.html" style="margin-top:1rem">返回列表</a></div>`;
      return;
    }

    const headers = {};
    const token = BlogAuth.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    let article;
    let comments = [];
    try {
      const res = await fetch(`/api/articles/${encodeURIComponent(id)}?count=1`, { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || '加载失败');
      article = data.article;
      comments = data.comments || [];
      if (token) {
        BlogAuth.api(`/api/history/${encodeURIComponent(id)}`, { method: 'POST' }).catch(() => {});
      }
    } catch (err) {
      root.innerHTML = `<div class="empty-state"><p>${escapeHtml(err.message || '文章不存在')}</p><a class="btn btn-primary" href="articles.html" style="margin-top:1rem">返回列表</a></div>`;
      return;
    }

    document.title = `${article.title} · 个人博客页面`;
    render(article, comments);

    function render(a, commentList) {
      const tags = (a.tags || [])
        .map((t) => `<a class="tag" href="articles.html?tag=${encodeURIComponent(t)}">${escapeHtml(t)}</a>`)
        .join('');

      const tree = buildCommentTree(commentList);
      const commentsHtml = tree.length
        ? tree.map((c) => renderComment(c)).join('')
        : `<p class="comment-empty">还没有评论，来抢沙发吧。</p>`;

      const loggedIn = !!BlogAuth.getToken();
      const isPhoto = a.type === 'photo';

      const authorBlock = a.authorId
        ? `<a class="article-author author-link" href="user.html?id=${encodeURIComponent(a.authorId)}" data-user-card="${escapeHtml(a.authorId)}">作者：${escapeHtml(a.authorName || '匿名')}</a>`
        : `<span class="article-author">作者：${escapeHtml(a.authorName || '匿名')}</span>`;

      const gallery =
        isPhoto && Array.isArray(a.images) && a.images.length
          ? `<div class="photo-gallery">${a.images
              .map(
                (url) =>
                  `<a class="photo-gallery-item" href="${escapeHtml(url)}" target="_blank" rel="noopener"><img src="${escapeHtml(url)}" alt="" /></a>`
              )
              .join('')}</div>`
          : '';

      const bodyHtml = a.content?.trim()
        ? contentToHtml(a.content)
        : isPhoto
          ? ''
          : contentToHtml('');

      root.innerHTML = `
        <a class="back-link" href="articles.html">← 返回列表</a>
        <header>
          <div class="article-meta">
            <span class="category">${escapeHtml(a.category)}</span>
            ${isPhoto ? '<span class="type-pill">照片日常</span>' : ''}
            ${authorBlock}
          </div>
          <h1 data-article-title></h1>
          <div class="meta-row">
            <span>${escapeHtml(a.date)}</span>
            <span>${isPhoto ? '照片记录' : `阅读约 ${escapeHtml(a.readTime)}`}</span>
            <span data-view-count>已阅读 ${a.views || 0} 次</span>
          </div>
        </header>
        <div class="article-content">${gallery}${bodyHtml}</div>
        <div class="article-footer-tags">
          <span>标签</span>
          ${tags || '<span class="skill-empty-hint">无</span>'}
        </div>

        <section class="article-engage" data-engage>
          <button type="button" class="engage-btn ${a.liked ? 'active like' : ''}" data-react="like" ${loggedIn ? '' : 'disabled'} title="好评">
            <span aria-hidden="true">👍</span>
            <span data-like-count>${a.likeCount || 0}</span>
          </button>
          <button type="button" class="engage-btn ${a.disliked ? 'active dislike' : ''}" data-react="dislike" ${loggedIn ? '' : 'disabled'} title="差评">
            <span aria-hidden="true">👎</span>
            <span data-dislike-count>${a.dislikeCount || 0}</span>
          </button>
          <button type="button" class="engage-btn ${a.favorited ? 'active star' : ''}" data-react="favorite" ${loggedIn ? '' : 'disabled'} title="收藏">
            <span aria-hidden="true">⭐</span>
            <span data-fav-count>${a.favoriteCount || 0}</span>
          </button>
          ${loggedIn ? '' : '<span class="engage-hint">登录后可评价与收藏</span>'}
        </section>

        <section class="article-comments" data-comments-section>
          <h2>评论 <small>（${commentList.length}）</small></h2>
          ${
            loggedIn
              ? `<form class="comment-form" data-comment-form>
                  <textarea data-comment-input rows="3" maxlength="1000" placeholder="写下你的看法…" required></textarea>
                  <button class="btn btn-primary" type="submit">发布评论</button>
                  <p class="form-msg" data-comment-msg></p>
                </form>`
              : `<p class="comment-login-tip">请先 <a href="login.html">登录</a> 后发表评论。</p>`
          }
          <div class="comment-list" data-comment-list>${commentsHtml}</div>
        </section>
      `;

      const titleEl = root.querySelector('[data-article-title]');
      if (titleEl && window.ShorelightTypewriter) {
        window.ShorelightTypewriter.run(titleEl, a.title, 32);
      } else if (titleEl) {
        titleEl.textContent = a.title;
      }

      bindEngage(a);
      bindComments(a.id, commentList);
    }

    function renderComment(c, depth = 0) {
      const kids = (c.children || []).map((child) => renderComment(child, depth + 1)).join('');
      return `
        <div class="comment-item" data-comment-id="${escapeHtml(c.id)}" style="margin-left:${Math.min(depth, 3) * 1.25}rem">
          <div class="comment-head">
            <a href="user.html?id=${encodeURIComponent(c.userId)}" data-user-card="${escapeHtml(c.userId)}">
              <img class="comment-avatar" src="${escapeHtml(c.userAvatar || '/uploads/avatars/default.svg')}" alt="" width="36" height="36" />
            </a>
            <div>
              <div class="comment-name"><a class="author-link" href="user.html?id=${encodeURIComponent(c.userId)}" data-user-card="${escapeHtml(c.userId)}">${escapeHtml(c.userName)}</a></div>
              <div class="comment-time">${escapeHtml(formatTime(c.createdAt))}</div>
            </div>
          </div>
          <p class="comment-body">${escapeHtml(c.content)}</p>
          <button type="button" class="comment-reply-btn" data-reply="${escapeHtml(c.id)}" ${BlogAuth.getToken() ? '' : 'hidden'}>回复</button>
          <div class="comment-reply-box" data-reply-box="${escapeHtml(c.id)}" hidden>
            <textarea rows="2" maxlength="1000" placeholder="回复 ${escapeHtml(c.userName)}…"></textarea>
            <div class="comment-reply-actions">
              <button type="button" class="btn btn-primary btn-small" data-send-reply="${escapeHtml(c.id)}">发送</button>
              <button type="button" class="btn btn-ghost btn-small" data-cancel-reply="${escapeHtml(c.id)}">取消</button>
            </div>
          </div>
          ${kids}
        </div>`;
    }

    function bindEngage(a) {
      root.querySelector('[data-engage]')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-react]');
        if (!btn || btn.disabled) return;
        if (!BlogAuth.getToken()) {
          location.href = 'login.html';
          return;
        }
        try {
          const data = await BlogAuth.api(`/api/articles/${encodeURIComponent(a.id)}/react`, {
            method: 'POST',
            body: JSON.stringify({ type: btn.dataset.react })
          });
          article = data.article;
          const section = root.querySelector('[data-engage]');
          section.querySelector('[data-react="like"]').classList.toggle('active', article.liked);
          section.querySelector('[data-react="dislike"]').classList.toggle('active', article.disliked);
          section.querySelector('[data-react="favorite"]').classList.toggle('active', article.favorited);
          section.querySelector('[data-like-count]').textContent = article.likeCount || 0;
          section.querySelector('[data-dislike-count]').textContent = article.dislikeCount || 0;
          section.querySelector('[data-fav-count]').textContent = article.favoriteCount || 0;
        } catch (err) {
          alert(err.message || '操作失败');
        }
      });
    }

    function bindComments(articleId, list) {
      comments = list;

      root.querySelector('[data-comment-form]')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = root.querySelector('[data-comment-input]');
        const msg = root.querySelector('[data-comment-msg]');
        const content = input.value.trim();
        if (!content) return;
        try {
          const data = await BlogAuth.api(`/api/articles/${encodeURIComponent(articleId)}/comments`, {
            method: 'POST',
            body: JSON.stringify({ content })
          });
          comments = data.comments || [];
          render(article, comments);
        } catch (err) {
          if (msg) {
            msg.className = 'form-msg error';
            msg.textContent = err.message;
          }
        }
      });

      root.querySelector('[data-comment-list]')?.addEventListener('click', async (e) => {
        const replyBtn = e.target.closest('[data-reply]');
        if (replyBtn) {
          const id = replyBtn.dataset.reply;
          const box = root.querySelector(`[data-reply-box="${id}"]`);
          if (box) box.hidden = !box.hidden;
          return;
        }

        const cancel = e.target.closest('[data-cancel-reply]');
        if (cancel) {
          const box = root.querySelector(`[data-reply-box="${cancel.dataset.cancelReply}"]`);
          if (box) box.hidden = true;
          return;
        }

        const send = e.target.closest('[data-send-reply]');
        if (!send) return;
        const parentId = send.dataset.sendReply;
        const box = root.querySelector(`[data-reply-box="${parentId}"]`);
        const text = box?.querySelector('textarea')?.value.trim();
        if (!text) return;
        try {
          const data = await BlogAuth.api(`/api/articles/${encodeURIComponent(articleId)}/comments`, {
            method: 'POST',
            body: JSON.stringify({ content: text, parentId })
          });
          comments = data.comments || [];
          render(article, comments);
        } catch (err) {
          alert(err.message || '回复失败');
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', initArticlePage);
})();
