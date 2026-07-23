(function () {
  const CATEGORY_PRESETS = {
    语言: ['HTML', 'CSS', 'JavaScript', 'TypeScript', 'C++', 'Java', 'Python', 'Go', 'C#', 'Rust'],
    框架: ['Vue', 'React', 'Angular', 'Next.js', 'Nuxt', 'Svelte', 'Express', 'Spring', 'Django', 'Flutter'],
    工程与协作: ['Git', 'Webpack', 'Vite', 'Docker', 'Node.js', 'Nginx', 'Linux', 'Figma', 'CI/CD'],
    数据库: ['MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'SQLite', 'Elasticsearch'],
    其他: ['Markdown', 'SEO', '测试', '性能优化', 'UI设计']
  };

  const CATEGORY_KEYS = Object.keys(CATEGORY_PRESETS);

  function uid() {
    return 'sk_' + Math.random().toString(36).slice(2, 10);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function resolveCategory(title) {
    if (CATEGORY_KEYS.includes(title)) return title;
    return '语言';
  }

  function categoryOptionsHtml(selected) {
    const current = resolveCategory(selected);
    return CATEGORY_KEYS.map(
      (key) =>
        `<option value="${escapeHtml(key)}" ${key === current ? 'selected' : ''}>${escapeHtml(key)}</option>`
    ).join('');
  }

  function suggestionsHtml(category, selectedTags) {
    const presets = CATEGORY_PRESETS[category] || [];
    const selected = new Set((selectedTags || []).map((t) => t.toLowerCase()));
    const available = presets.filter((t) => !selected.has(t.toLowerCase()));

    if (!available.length) {
      return `<p class="skill-suggest-empty">该分类推荐标签已全部添加，也可手动输入。</p>`;
    }

    return `
      <div class="skill-suggest-label">推荐标签（点击添加）</div>
      <div class="skill-suggest-list">
        ${available
          .map(
            (t) =>
              `<button type="button" class="skill-suggest-chip" data-suggest-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`
          )
          .join('')}
      </div>
    `;
  }

  function initSkills() {
    const root = document.querySelector('[data-skills-root]');
    if (!root) return;

    const grid = root.querySelector('[data-skills-grid]');
    const actions = root.querySelector('[data-skills-actions]');
    const status = root.querySelector('[data-skills-status]');
    let skills = [];
    let canEdit = false;
    let editing = false;
    let saving = false;

    function authHeaders() {
      const headers = {};
      const token = window.BlogAuth?.getToken?.();
      if (token) headers.Authorization = `Bearer ${token}`;
      return headers;
    }

    function setStatus(text, type) {
      if (!status) return;
      status.textContent = text || '';
      status.className = 'skills-status' + (type ? ' ' + type : '');
    }

    function collectFromDom() {
      const cards = [...grid.querySelectorAll('[data-skill-card]')];
      return cards.map((card) => {
        const select = card.querySelector('[data-skill-category]');
        const titleEl = card.querySelector('h3');
        const tagEls = card.querySelectorAll('[data-tag-text]');
        return {
          id: card.dataset.id || uid(),
          title: (select?.value || titleEl?.textContent || '').trim() || '语言',
          tags: [...tagEls].map((el) => el.textContent.trim()).filter(Boolean)
        };
      });
    }

    function refreshSuggestions(card) {
      const select = card.querySelector('[data-skill-category]');
      const box = card.querySelector('[data-skill-suggest]');
      if (!select || !box) return;
      const tags = [...card.querySelectorAll('[data-tag-text]')].map((el) => el.textContent.trim());
      box.innerHTML = suggestionsHtml(select.value, tags);
    }

    function addTagToCard(card, value) {
      const tag = String(value || '').trim();
      if (!tag) return;
      const wrap = card.querySelector('[data-tags]');
      const exists = [...wrap.querySelectorAll('[data-tag-text]')].some(
        (el) => el.textContent.trim().toLowerCase() === tag.toLowerCase()
      );
      if (exists) return;

      wrap.insertAdjacentHTML(
        'beforeend',
        `<span class="tag skill-tag-edit">
          <span data-tag-text>${escapeHtml(tag)}</span>
          <button type="button" class="tag-remove" data-remove-tag aria-label="删除标签">×</button>
        </span>`
      );
      refreshSuggestions(card);
    }

    function renderActions() {
      if (!actions) return;
      if (!canEdit) {
        actions.innerHTML = '';
        return;
      }

      if (editing) {
        actions.innerHTML = `
          <button type="button" class="btn btn-primary" data-save-skills>保存</button>
          <button type="button" class="btn btn-ghost" data-cancel-skills>取消</button>
        `;
      } else {
        actions.innerHTML = `
          <button type="button" class="btn btn-ghost" data-edit-skills>编辑</button>
        `;
      }
    }

    function render() {
      const inEdit = canEdit && editing;
      const desc = root.querySelector('[data-skills-desc]');
      if (desc) {
        desc.textContent = canEdit
          ? '点击「编辑」选择分类，再点推荐标签添加。'
          : '登录后开始编辑';
      }

      const cardsHtml = skills
        .map((item) => {
          if (inEdit) {
            const category = resolveCategory(item.title);
            const tags = (item.tags || [])
              .map(
                (t) => `
                <span class="tag skill-tag-edit">
                  <span data-tag-text>${escapeHtml(t)}</span>
                  <button type="button" class="tag-remove" data-remove-tag aria-label="删除标签">×</button>
                </span>`
              )
              .join('');
            return `
              <article class="skill-group skill-card-edit" data-skill-card data-id="${escapeHtml(item.id)}">
                <div class="skill-card-top">
                  <select class="skill-category-select" data-skill-category aria-label="选择技能分类">
                    ${categoryOptionsHtml(category)}
                  </select>
                  <button type="button" class="skill-delete" data-remove-card aria-label="删除此分类">删除</button>
                </div>
                <div class="skill-suggest" data-skill-suggest>
                  ${suggestionsHtml(category, item.tags || [])}
                </div>
                <div class="skill-tags" data-tags>${tags}</div>
                <div class="skill-add-tag-row">
                  <input type="text" data-new-tag maxlength="24" placeholder="自定义技能，回车添加" />
                  <button type="button" class="btn btn-ghost skill-mini-btn" data-add-tag>添加</button>
                </div>
              </article>`;
          }

          const tags = (item.tags || [])
            .map((t) => `<span class="tag"><span data-tag-text>${escapeHtml(t)}</span></span>`)
            .join('');
          return `
            <article class="skill-group" data-skill-card data-id="${escapeHtml(item.id)}">
              <h3>${escapeHtml(item.title)}</h3>
              <div class="skill-tags">${tags || '<span class="skill-empty-hint">暂无技能标签</span>'}</div>
            </article>`;
        })
        .join('');

      const addCard = inEdit
        ? `<button type="button" class="skill-add-card" data-add-card aria-label="添加技能分类">
            <span class="skill-add-plus">+</span>
            <span>添加分类</span>
          </button>`
        : '';

      const emptyHint =
        !skills.length && !inEdit && canEdit
          ? `<div class="skill-empty-state">还没有技能内容，点击「编辑」后通过「+」添加。</div>`
          : '';

      grid.innerHTML = emptyHint + cardsHtml + addCard;
      renderActions();
    }

    function addCard() {
      skills = collectFromDom();
      skills.push({ id: uid(), title: '语言', tags: [] });
      render();
    }

    async function saveAndExit() {
      if (!canEdit || !editing || saving) return;
      skills = collectFromDom();
      saving = true;
      setStatus('保存中…');
      try {
        const data = await BlogAuth.api('/api/skills', {
          method: 'PUT',
          body: JSON.stringify({ skills })
        });
        skills = data.skills || skills;
        editing = false;
        render();
        setStatus('已保存', 'ok');
        setTimeout(() => setStatus(''), 1600);
      } catch (err) {
        setStatus(err.message || '保存失败', 'err');
      } finally {
        saving = false;
      }
    }

    async function loadSkills() {
      const data = await fetch('/api/skills', { headers: authHeaders() }).then((r) => r.json());
      canEdit = !!data.canEdit;
      // 首页：未登录不展示他人技能，仅登录后显示自己的
      skills = canEdit && Array.isArray(data.skills) ? data.skills : [];
      return data;
    }

    async function cancelEdit() {
      editing = false;
      try {
        await loadSkills();
      } catch {
        /* keep local */
      }
      render();
      setStatus('');
    }

    grid.addEventListener('change', (e) => {
      if (!canEdit || !editing) return;
      const select = e.target.closest('[data-skill-category]');
      if (!select) return;
      const card = select.closest('[data-skill-card]');
      if (!card) return;
      // 切换分类时清空已选标签，避免语言标签留在框架分类下
      const tagsWrap = card.querySelector('[data-tags]');
      if (tagsWrap) tagsWrap.innerHTML = '';
      refreshSuggestions(card);
    });

    grid.addEventListener('click', (e) => {
      if (!canEdit || !editing) return;

      if (e.target.closest('[data-add-card]')) {
        addCard();
        return;
      }

      const suggestBtn = e.target.closest('[data-suggest-tag]');
      if (suggestBtn) {
        const card = suggestBtn.closest('[data-skill-card]');
        if (card) addTagToCard(card, suggestBtn.dataset.suggestTag);
        return;
      }

      const card = e.target.closest('[data-skill-card]');
      if (!card) return;

      if (e.target.closest('[data-remove-card]')) {
        card.remove();
        skills = collectFromDom();
        render();
        return;
      }

      if (e.target.closest('[data-remove-tag]')) {
        e.target.closest('.skill-tag-edit')?.remove();
        refreshSuggestions(card);
        return;
      }

      if (e.target.closest('[data-add-tag]')) {
        const input = card.querySelector('[data-new-tag]');
        addTagToCard(card, input?.value);
        if (input) input.value = '';
      }
    });

    grid.addEventListener('keydown', (e) => {
      if (!canEdit || !editing) return;
      if (e.key === 'Enter' && e.target.matches('[data-new-tag]')) {
        e.preventDefault();
        e.target.closest('[data-skill-card]')?.querySelector('[data-add-tag]')?.click();
      }
    });

    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-edit-skills]')) {
        if (!canEdit) return;
        editing = true;
        setStatus('编辑的是你自己的技能栈，保存后访客也能看到');
        render();
        return;
      }
      if (e.target.closest('[data-save-skills]')) {
        saveAndExit();
        return;
      }
      if (e.target.closest('[data-cancel-skills]')) {
        cancelEdit();
      }
    });

    async function boot() {
      if (window.BlogAuth?.refreshUser) {
        await BlogAuth.refreshUser();
      }
      try {
        await loadSkills();
      } catch {
        skills = [];
        canEdit = false;
      }

      editing = false;
      render();
    }

    boot();
  }

  document.addEventListener('DOMContentLoaded', initSkills);
})();
