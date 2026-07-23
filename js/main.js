(function () {
  const THEME_KEY = 'shorelight-theme';

  /* ---------- Theme ---------- */
  function getPreferredTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.setAttribute('aria-label', theme === 'dark' ? '切换到亮色主题' : '切换到暗黑主题');
    });
  }

  function initTheme() {
    applyTheme(getPreferredTheme());
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(next);
      });
    });
  }

  /* ---------- Mobile nav ---------- */
  function initNav() {
    const toggle = document.querySelector('[data-menu-toggle]');
    const links = document.querySelector('.nav-links');
    if (!toggle || !links) return;

    toggle.addEventListener('click', () => {
      const open = links.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });

    links.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => {
        links.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ---------- Scroll reveal ---------- */
  function initReveal() {
    const nodes = document.querySelectorAll('.reveal');
    if (!nodes.length) return;

    if (!('IntersectionObserver' in window)) {
      nodes.forEach((n) => n.classList.add('visible'));
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    nodes.forEach((n) => io.observe(n));
  }

  /* ---------- Helpers ---------- */
  function formatDateParts(iso) {
    const d = new Date(iso + 'T00:00:00');
    const day = String(d.getDate()).padStart(2, '0');
    const month = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { day, month };
  }

  function getArticles() {
    return Array.isArray(window.BLOG_ARTICLES) ? window.BLOG_ARTICLES : [];
  }

  async function loadArticles() {
    try {
      const headers = {};
      const token = localStorage.getItem('blog_token');
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/articles', { headers });
      const data = await res.json();
      window.BLOG_ARTICLES = Array.isArray(data.articles) ? data.articles : [];
    } catch {
      if (!Array.isArray(window.BLOG_ARTICLES)) window.BLOG_ARTICLES = [];
    }
    return getArticles();
  }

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

  function debounce(fn, wait) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  function getQuery() {
    return new URLSearchParams(window.location.search);
  }

  function setQuery(params) {
    const url = new URL(window.location.href);
    ['q', 'category', 'tag'].forEach((key) => {
      const val = params[key];
      if (val) url.searchParams.set(key, val);
      else url.searchParams.delete(key);
    });
    history.replaceState(null, '', url);
  }

  /* ---------- Article list ---------- */
  function filterArticles(list, { q, category, tag }) {
    const keyword = (q || '').trim().toLowerCase();
    return list.filter((a) => {
      const hitQ =
        !keyword ||
        [a.title, a.excerpt, a.content, a.category, a.authorName, ...(a.tags || [])]
          .join(' ')
          .toLowerCase()
          .includes(keyword);
      const hitCat = !category || a.category === category;
      const hitTag = !tag || (a.tags || []).includes(tag);
      return hitQ && hitCat && hitTag;
    });
  }

  function renderArticleItem(article) {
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
            <span class="category">${escapeHtml(article.category || '')}</span>
            ${
              article.authorId
                ? `<span class="article-author-inline"><a class="author-link" href="user.html?id=${encodeURIComponent(article.authorId)}" data-user-card="${escapeHtml(article.authorId)}">${escapeHtml(article.authorName || '匿名')}</a></span>`
                : `<span class="article-author-inline">${escapeHtml(article.authorName || '匿名')}</span>`
            }
            <span class="article-views-inline">阅读 ${article.views || 0}</span>
            ${tags}
          </div>
        </div>
      </a>
    `;
  }

  function renderUserResult(user) {
    const avatar = user.avatar || '/uploads/avatars/default.svg';
    return `
      <a class="user-search-item" href="user.html?id=${encodeURIComponent(user.id)}">
        <img src="${escapeHtml(avatar)}" alt="" />
        <span>
          <strong>${escapeHtml(user.nickname || user.username)}</strong>
          <small>@${escapeHtml(user.username)}</small>
        </span>
      </a>`;
  }

  function initArticleList() {
    const listEl = document.querySelector('[data-article-list]');
    if (!listEl) return;

    const articles = getArticles().slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    const searchInput = document.querySelector('[data-search]');
    const userResultsEl = document.querySelector('[data-user-results]');
    const categorySelect = document.querySelector('[data-category-select]');
    const tagCloud = document.querySelector('[data-tag-cloud]');
    const categoryList = document.querySelector('[data-category-list]');
    const resultCount = document.querySelector('[data-result-count]');

    const categories = [...new Set(articles.map((a) => a.category))];
    const tags = [...new Set(articles.flatMap((a) => a.tags || []))].sort();

    const params = getQuery();
    let state = {
      q: params.get('q') || '',
      category: params.get('category') || '',
      tag: params.get('tag') || ''
    };
    let userHits = [];

    if (searchInput) searchInput.value = state.q;

    if (categorySelect) {
      categorySelect.innerHTML =
        '<option value="">全部分类</option>' +
        categories.map((c) => `<option value="${c}">${c}</option>`).join('');
      categorySelect.value = state.category;
    }

    if (categoryList) {
      const counts = categories.map((c) => ({
        name: c,
        count: articles.filter((a) => a.category === c).length
      }));
      categoryList.innerHTML =
        `<li><button type="button" data-cat="" class="${!state.category ? 'active' : ''}">全部 <span class="count">${articles.length}</span></button></li>` +
        counts
          .map(
            (c) =>
              `<li><button type="button" data-cat="${c.name}" class="${state.category === c.name ? 'active' : ''}">${c.name} <span class="count">${c.count}</span></button></li>`
          )
          .join('');

      categoryList.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-cat]');
        if (!btn) return;
        state.category = btn.dataset.cat || '';
        if (categorySelect) categorySelect.value = state.category;
        render();
      });
    }

    if (tagCloud) {
      tagCloud.innerHTML = tags
        .map(
          (t) =>
            `<button type="button" class="tag tag-clickable ${state.tag === t ? 'active' : ''}" data-tag="${t}">${t}</button>`
        )
        .join('');

      tagCloud.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-tag]');
        if (!btn) return;
        const t = btn.dataset.tag;
        state.tag = state.tag === t ? '' : t;
        render();
      });
    }

    function renderUsers() {
      if (!userResultsEl) return;
      const q = (state.q || '').trim();
      if (!q || !userHits.length) {
        userResultsEl.hidden = true;
        userResultsEl.innerHTML = '';
        return;
      }
      userResultsEl.hidden = false;
      userResultsEl.innerHTML = `
        <div class="user-search-label">用户账号</div>
        <div class="user-search-list">${userHits.map(renderUserResult).join('')}</div>`;
    }

    async function searchUsers(q) {
      const keyword = (q || '').trim();
      if (!keyword) {
        userHits = [];
        renderUsers();
        return;
      }
      try {
        const res = await fetch(`/api/users/search?q=${encodeURIComponent(keyword)}`);
        const data = await res.json();
        userHits = Array.isArray(data.users) ? data.users : [];
      } catch {
        userHits = [];
      }
      renderUsers();
    }

    function render() {
      const filtered = filterArticles(articles, state);
      setQuery(state);
      renderUsers();

      if (resultCount) {
        resultCount.textContent = `共 ${filtered.length} 篇`;
      }

      if (!filtered.length) {
        listEl.innerHTML = `
          <div class="empty-state">
            <p>没有找到匹配的内容。</p>
            <button type="button" class="btn btn-ghost" data-clear-filters style="margin-top:1rem">清除筛选</button>
          </div>
        `;
        const clearBtn = listEl.querySelector('[data-clear-filters]');
        if (clearBtn) {
          clearBtn.addEventListener('click', () => {
            state = { q: '', category: '', tag: '' };
            userHits = [];
            if (searchInput) searchInput.value = '';
            if (categorySelect) categorySelect.value = '';
            render();
            searchUsers('');
          });
        }
      } else {
        listEl.innerHTML = filtered.map(renderArticleItem).join('');
      }

      if (categoryList) {
        categoryList.querySelectorAll('button[data-cat]').forEach((btn) => {
          btn.classList.toggle('active', (btn.dataset.cat || '') === state.category);
        });
      }

      if (tagCloud) {
        tagCloud.querySelectorAll('[data-tag]').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.tag === state.tag);
        });
      }
    }

    if (searchInput) {
      searchInput.addEventListener(
        'input',
        debounce(() => {
          state.q = searchInput.value;
          render();
          searchUsers(state.q);
        }, 200)
      );
    }

    if (categorySelect) {
      categorySelect.addEventListener('change', () => {
        state.category = categorySelect.value;
        render();
      });
    }

    render();
    if (state.q) searchUsers(state.q);
  }

  /* ---------- Boot ---------- */
  document.addEventListener('DOMContentLoaded', async () => {
    initTheme();
    initNav();
    initReveal();
    await loadArticles();
    initArticleList();
  });
})();
