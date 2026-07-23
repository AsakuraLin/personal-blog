(function () {
  function uid() {
    return 'ar_' + Math.random().toString(36).slice(2, 10);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDateParts(iso) {
    const d = new Date((iso || '') + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return { day: '--', month: '----.--' };
    return {
      day: String(d.getDate()).padStart(2, '0'),
      month: `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}`
    };
  }

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  function initHomeArticles() {
    const root = document.querySelector('[data-articles-root]');
    if (!root) return;

    const listEl = root.querySelector('[data-articles-editor]');
    const actions = root.querySelector('[data-articles-actions]');
    const status = root.querySelector('[data-articles-status]');
    let articles = [];
    let draft = [];
    let userId = null;
    let isLoggedIn = false;
    let editing = false;
    let saving = false;

    function setStatus(text, type) {
      if (!status) return;
      status.textContent = text || '';
      status.className = 'skills-status' + (type ? ' ' + type : '');
    }

    function myArticles(list) {
      if (!userId) return [];
      return list.filter((a) => !a.authorId || a.authorId === userId);
    }

    function collectFromDom() {
      return [...listEl.querySelectorAll('[data-article-card]')].map((card) => {
        const type = card.querySelector('[data-a-type]')?.value === 'photo' ? 'photo' : 'article';
        let images = [];
        try {
          images = JSON.parse(card.querySelector('[data-a-images]')?.value || '[]');
        } catch {
          images = [];
        }
        const content =
          type === 'photo'
            ? card.querySelector('[data-photo-fields] [data-a-content]')?.value || ''
            : card.querySelector('[data-article-fields] [data-a-content]')?.value || '';
        const excerpt =
          type === 'photo'
            ? (content.trim().split(/\n/)[0] || '').slice(0, 80)
            : card.querySelector('[data-a-excerpt]')?.value.trim() || '';
        return {
          id: card.dataset.id || uid(),
          type,
          title: card.querySelector('[data-a-title]')?.value.trim() || (type === 'photo' ? '日常照片' : '未命名文章'),
          excerpt,
          category:
            card.querySelector('[data-a-category]')?.value.trim() || (type === 'photo' ? '日常' : '随笔'),
          tags: (card.querySelector('[data-a-tags]')?.value || '')
            .split(/[,，]/)
            .map((t) => t.trim())
            .filter(Boolean),
          date: card.querySelector('[data-a-date]')?.value || today(),
          content,
          images
        };
      });
    }

    function renderActions() {
      if (!actions) return;
      if (!isLoggedIn) {
        actions.innerHTML = '';
        return;
      }
      actions.innerHTML = editing
        ? `<button type="button" class="btn btn-primary" data-save-articles>保存</button>
           <button type="button" class="btn btn-ghost" data-cancel-articles>取消</button>`
        : `<button type="button" class="btn btn-ghost" data-edit-articles>编辑我的内容</button>`;
    }

    function renderViewItem(article) {
      const { day, month } = formatDateParts(article.date);
      const tags = (article.tags || [])
        .map((t) => `<span class="tag tag-muted">${escapeHtml(t)}</span>`)
        .join('');
      const isPhoto = article.type === 'photo';
      const cover =
        isPhoto && article.images?.[0]
          ? `<div class="article-thumb"><img src="${escapeHtml(article.images[0])}" alt="" /></div>`
          : `<div class="article-date">
              <span class="day">${day}</span>
              <span>${month}</span>
            </div>`;
      return `
        <a class="article-item ${isPhoto ? 'is-photo' : ''}" href="article.html?id=${encodeURIComponent(article.id)}">
          ${cover}
          <div>
            <h2>${escapeHtml(article.title)} ${isPhoto ? '<span class="type-pill">照片</span>' : ''}</h2>
            <p class="excerpt">${escapeHtml(article.excerpt || '')}</p>
            <div class="article-meta">
              <span class="category">${escapeHtml(article.category || (isPhoto ? '日常' : '随笔'))}</span>
              ${
                article.authorId
                  ? `<span class="article-author-inline"><a class="author-link" href="user.html?id=${encodeURIComponent(article.authorId)}" data-user-card="${escapeHtml(article.authorId)}">${escapeHtml(article.authorName || '匿名')}</a></span>`
                  : `<span class="article-author-inline">${escapeHtml(article.authorName || '匿名')}</span>`
              }
              <span class="article-views-inline">阅读 ${article.views || 0}</span>
              ${tags}
            </div>
          </div>
        </a>`;
    }

    function imagesPreviewHtml(images) {
      if (!images?.length) return '<span class="skill-empty-hint">尚未上传照片</span>';
      return images
        .map(
          (url, i) => `
        <span class="photo-preview-item">
          <img src="${escapeHtml(url)}" alt="" />
          <button type="button" data-remove-image="${i}" aria-label="移除">×</button>
        </span>`
        )
        .join('');
    }

    function renderEditCard(item) {
      const type = item.type === 'photo' ? 'photo' : 'article';
      const images = Array.isArray(item.images) ? item.images : [];
      return `
        <article class="article-edit-card" data-article-card data-id="${escapeHtml(item.id)}">
          <div class="content-edit-row">
            <label class="content-field">类型
              <select data-a-type>
                <option value="article" ${type === 'article' ? 'selected' : ''}>文章</option>
                <option value="photo" ${type === 'photo' ? 'selected' : ''}>照片日常</option>
              </select>
            </label>
            <button type="button" class="skill-delete" data-remove-article>删除</button>
          </div>
          <div class="content-edit-row">
            <label class="content-field">标题
              <input data-a-title type="text" maxlength="100" value="${escapeHtml(item.title || '')}" />
            </label>
          </div>
          <div class="content-edit-row">
            <label class="content-field">分类
              <input data-a-category type="text" maxlength="20" value="${escapeHtml(item.category || (type === 'photo' ? '日常' : '随笔'))}" />
            </label>
            <label class="content-field">日期
              <input data-a-date type="date" value="${escapeHtml(item.date || today())}" />
            </label>
          </div>
          <label class="content-field">标签（逗号分隔）
            <input data-a-tags type="text" value="${escapeHtml((item.tags || []).join('，'))}" />
          </label>
          <div data-article-fields ${type === 'photo' ? 'hidden' : ''}>
            <label class="content-field">摘要
              <textarea data-a-excerpt rows="2" maxlength="200">${escapeHtml(item.excerpt || '')}</textarea>
            </label>
            <label class="content-field">正文（纯文本，空行分段）
              <textarea data-a-content rows="6" maxlength="20000">${escapeHtml(item.content || '')}</textarea>
            </label>
          </div>
          <div data-photo-fields ${type === 'article' ? 'hidden' : ''}>
            <label class="content-field">照片说明
              <textarea data-a-content rows="3" maxlength="2000">${escapeHtml(item.content || '')}</textarea>
            </label>
            <label class="content-field">上传照片（最多 9 张）
              <input type="file" accept="image/*" multiple data-a-upload />
            </label>
            <input type="hidden" data-a-images value="${escapeHtml(JSON.stringify(images))}" />
            <div class="photo-preview-list" data-a-images-preview>${imagesPreviewHtml(images)}</div>
          </div>
        </article>`;
    }

    function render() {
      const inEdit = isLoggedIn && editing;

      if (!inEdit) {
        const sorted = articles.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
        listEl.innerHTML = sorted.length
          ? sorted.map(renderViewItem).join('')
          : `<div class="skill-empty-state">${
              isLoggedIn ? '还没有内容，点击「编辑我的内容」发布文章或照片。' : '暂无内容。'
            }</div>`;
        renderActions();
        return;
      }

      const cards = draft.map(renderEditCard).join('');
      listEl.innerHTML =
        (cards || `<div class="skill-empty-state">还没有内容，点击下方按钮添加。</div>`) +
        `<div class="add-content-row">
          <button type="button" class="skill-add-card" data-add-article style="min-height:100px">
            <span class="skill-add-plus">+</span><span>添加文章</span>
          </button>
          <button type="button" class="skill-add-card" data-add-photo style="min-height:100px">
            <span class="skill-add-plus">+</span><span>添加照片日常</span>
          </button>
        </div>`;
      renderActions();
    }

    function addItem(type) {
      draft = collectFromDom();
      draft.unshift({
        id: uid(),
        type,
        title: type === 'photo' ? '日常照片' : '新文章',
        excerpt: '',
        category: type === 'photo' ? '日常' : '随笔',
        tags: [],
        date: today(),
        content: '',
        images: []
      });
      render();
    }

    async function reloadAll() {
      const headers = {};
      const token = BlogAuth.getToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      const data = await fetch('/api/articles', { headers }).then((r) => r.json());
      articles = Array.isArray(data.articles) ? data.articles : [];
      window.BLOG_ARTICLES = articles;
    }

    async function saveAndExit() {
      if (!isLoggedIn || !editing || saving) return;
      draft = collectFromDom();
      const invalidPhoto = draft.find((d) => d.type === 'photo' && !(d.images && d.images.length));
      if (invalidPhoto) {
        setStatus('照片动态至少需要上传 1 张图片', 'err');
        return;
      }
      saving = true;
      setStatus('保存中…');
      try {
        await BlogAuth.api('/api/articles', {
          method: 'PUT',
          body: JSON.stringify({ articles: draft })
        });
        await reloadAll();
        editing = false;
        render();
        setStatus('已保存', 'ok');
        setTimeout(() => setStatus(''), 2200);
      } catch (err) {
        setStatus(err.message || '保存失败', 'err');
      } finally {
        saving = false;
      }
    }

    async function cancelEdit() {
      editing = false;
      try {
        await reloadAll();
      } catch {
        /* keep */
      }
      render();
      setStatus('');
    }

    async function uploadToCard(card, files) {
      if (!files?.length) return;
      const hidden = card.querySelector('[data-a-images]');
      let images = [];
      try {
        images = JSON.parse(hidden.value || '[]');
      } catch {
        images = [];
      }
      if (images.length >= 9) {
        setStatus('每条照片动态最多 9 张', 'err');
        return;
      }
      const fd = new FormData();
      [...files].slice(0, 9 - images.length).forEach((f) => fd.append('images', f));
      setStatus('上传中…');
      try {
        const data = await BlogAuth.api('/api/articles/upload', { method: 'POST', body: fd });
        images = images.concat(data.urls || []).slice(0, 9);
        hidden.value = JSON.stringify(images);
        card.querySelector('[data-a-images-preview]').innerHTML = imagesPreviewHtml(images);
        setStatus('照片已上传，记得保存', 'ok');
      } catch (err) {
        setStatus(err.message || '上传失败', 'err');
      }
    }

    listEl.addEventListener('click', (e) => {
      if (!isLoggedIn || !editing) return;
      if (e.target.closest('[data-add-article]')) {
        addItem('article');
        return;
      }
      if (e.target.closest('[data-add-photo]')) {
        addItem('photo');
        return;
      }
      if (e.target.closest('[data-remove-article]')) {
        e.target.closest('[data-article-card]')?.remove();
        draft = collectFromDom();
        render();
        return;
      }
      const removeImg = e.target.closest('[data-remove-image]');
      if (removeImg) {
        const card = removeImg.closest('[data-article-card]');
        const hidden = card.querySelector('[data-a-images]');
        let images = [];
        try {
          images = JSON.parse(hidden.value || '[]');
        } catch {
          images = [];
        }
        images.splice(Number(removeImg.dataset.removeImage), 1);
        hidden.value = JSON.stringify(images);
        card.querySelector('[data-a-images-preview]').innerHTML = imagesPreviewHtml(images);
      }
    });

    listEl.addEventListener('change', (e) => {
      if (!editing) return;
      const typeSel = e.target.closest('[data-a-type]');
      if (typeSel) {
        const card = typeSel.closest('[data-article-card]');
        const isPhoto = typeSel.value === 'photo';
        card.querySelector('[data-article-fields]').hidden = isPhoto;
        card.querySelector('[data-photo-fields]').hidden = !isPhoto;
        const cat = card.querySelector('[data-a-category]');
        if (cat && (!cat.value || cat.value === '随笔' || cat.value === '日常')) {
          cat.value = isPhoto ? '日常' : '随笔';
        }
        return;
      }
      const upload = e.target.closest('[data-a-upload]');
      if (upload) {
        uploadToCard(upload.closest('[data-article-card]'), upload.files);
        upload.value = '';
      }
    });

    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-edit-articles]')) {
        editing = true;
        draft = myArticles(articles).map((a) => ({ ...a, images: a.images || [] }));
        setStatus('可发布文章或照片日常；保存后所有账号都能看到');
        render();
      } else if (e.target.closest('[data-save-articles]')) {
        saveAndExit();
      } else if (e.target.closest('[data-cancel-articles]')) {
        cancelEdit();
      }
    });

    async function boot() {
      const user = window.BlogAuth?.refreshUser ? await BlogAuth.refreshUser() : null;
      isLoggedIn = !!user;
      userId = user?.id || null;
      try {
        await reloadAll();
      } catch {
        articles = [];
      }
      editing = false;
      render();
    }

    boot();
  }

  document.addEventListener('DOMContentLoaded', initHomeArticles);
})();
