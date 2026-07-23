(function () {
  const COVERS = [
    { value: 'cover-a', label: '青绿' },
    { value: 'cover-b', label: '暖橙' },
    { value: 'cover-c', label: '海蓝' },
    { value: 'cover-d', label: '紫褐' }
  ];

  function uid() {
    return 'pj_' + Math.random().toString(36).slice(2, 10);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function initProjects() {
    const root = document.querySelector('[data-projects-root]');
    if (!root) return;

    const grid = root.querySelector('[data-projects-grid]');
    const actions = root.querySelector('[data-projects-actions]');
    const status = root.querySelector('[data-projects-status]');
    let projects = [];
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
      return [...grid.querySelectorAll('[data-project-card]')].map((card, index) => ({
        id: card.dataset.id || uid(),
        title: card.querySelector('[data-p-title]')?.value.trim() || '未命名项目',
        description: card.querySelector('[data-p-desc]')?.value.trim() || '',
        tags: (card.querySelector('[data-p-tags]')?.value || '')
          .split(/[,，]/)
          .map((t) => t.trim())
          .filter(Boolean),
        link: card.querySelector('[data-p-link]')?.value.trim() || '',
        linkText: card.querySelector('[data-p-link-text]')?.value.trim() || '查看详情',
        cover: card.querySelector('[data-p-cover]')?.value || COVERS[index % COVERS.length].value
      }));
    }

    function coverOptions(selected) {
      return COVERS.map(
        (c) =>
          `<option value="${c.value}" ${c.value === selected ? 'selected' : ''}>${c.label}</option>`
      ).join('');
    }

    function renderActions() {
      if (!actions) return;
      if (!canEdit) {
        actions.innerHTML = '';
        return;
      }
      actions.innerHTML = editing
        ? `<button type="button" class="btn btn-primary" data-save-projects>保存</button>
           <button type="button" class="btn btn-ghost" data-cancel-projects>取消</button>`
        : `<button type="button" class="btn btn-ghost" data-edit-projects>编辑</button>`;
    }

    function render() {
      const inEdit = canEdit && editing;

      if (!projects.length && !inEdit) {
        grid.innerHTML = `<div class="skill-empty-state" style="grid-column:1/-1">${
          canEdit ? '还没有项目，点击「编辑」后通过「+」添加。' : '暂无项目作品。'
        }</div>`;
        renderActions();
        return;
      }

      const cards = projects
        .map((item, index) => {
          const mark = String(index + 1).padStart(2, '0');
          if (inEdit) {
            return `
              <article class="project project-edit-card" data-project-card data-id="${escapeHtml(item.id)}">
                <div class="project-body" style="padding-top:1.25rem">
                  <div class="content-edit-row">
                    <label>标题<input data-p-title type="text" maxlength="60" value="${escapeHtml(item.title)}" /></label>
                    <button type="button" class="skill-delete" data-remove-project>删除</button>
                  </div>
                  <label class="content-field">简介
                    <textarea data-p-desc rows="3" maxlength="300">${escapeHtml(item.description)}</textarea>
                  </label>
                  <label class="content-field">标签（逗号分隔）
                    <input data-p-tags type="text" value="${escapeHtml((item.tags || []).join('，'))}" placeholder="如：Vue，设计" />
                  </label>
                  <div class="content-edit-row">
                    <label class="content-field">链接
                      <input data-p-link type="text" value="${escapeHtml(item.link || '')}" placeholder="https:// 或 articles.html" />
                    </label>
                    <label class="content-field">链接文字
                      <input data-p-link-text type="text" maxlength="20" value="${escapeHtml(item.linkText || '查看详情')}" />
                    </label>
                  </div>
                  <label class="content-field">封面配色
                    <select data-p-cover>${coverOptions(item.cover || COVERS[index % 4].value)}</select>
                  </label>
                </div>
              </article>`;
          }

          const tags = (item.tags || [])
            .map((t) => `<span class="tag tag-muted">${escapeHtml(t)}</span>`)
            .join('');
          const link =
            item.link
              ? `<div class="project-links"><a href="${escapeHtml(item.link)}" ${
                  /^https?:/i.test(item.link) ? 'target="_blank" rel="noopener"' : ''
                }>${escapeHtml(item.linkText || '查看详情')}</a></div>`
              : '';

          return `
            <article class="project hologram" data-project-card data-id="${escapeHtml(item.id)}">
              <div class="project-cover ${escapeHtml(item.cover || 'cover-a')}" data-mark="${mark}"></div>
              <div class="project-body">
                <h3>${escapeHtml(item.title)}</h3>
                <p>${escapeHtml(item.description)}</p>
                <div class="skill-tags">${tags}</div>
                ${link}
              </div>
            </article>`;
        })
        .join('');

      const addBtn = inEdit
        ? `<button type="button" class="skill-add-card" data-add-project>
            <span class="skill-add-plus">+</span><span>添加项目</span>
          </button>`
        : '';

      grid.innerHTML = cards + addBtn;
      renderActions();
    }

    function addProject() {
      projects = collectFromDom();
      projects.push({
        id: uid(),
        title: '新项目',
        description: '',
        tags: [],
        link: '',
        linkText: '查看详情',
        cover: COVERS[projects.length % COVERS.length].value
      });
      render();
    }

    async function loadProjects() {
      const data = await fetch('/api/projects', { headers: authHeaders() }).then((r) => r.json());
      projects = Array.isArray(data.projects) ? data.projects : [];
      canEdit = !!data.canEdit;
      return data;
    }

    async function saveAndExit() {
      if (!canEdit || !editing || saving) return;
      projects = collectFromDom();
      saving = true;
      setStatus('保存中…');
      try {
        const data = await BlogAuth.api('/api/projects', {
          method: 'PUT',
          body: JSON.stringify({ projects })
        });
        projects = data.projects || projects;
        canEdit = true;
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

    async function cancelEdit() {
      editing = false;
      try {
        await loadProjects();
      } catch {
        /* keep */
      }
      render();
      setStatus('');
    }

    grid.addEventListener('click', (e) => {
      if (!canEdit || !editing) return;
      if (e.target.closest('[data-add-project]')) {
        addProject();
        return;
      }
      if (e.target.closest('[data-remove-project]')) {
        e.target.closest('[data-project-card]')?.remove();
        projects = collectFromDom();
        render();
      }
    });

    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-edit-projects]')) {
        if (!canEdit) return;
        editing = true;
        setStatus('编辑的是你自己的项目，保存后访客也能看到');
        render();
      } else if (e.target.closest('[data-save-projects]')) {
        saveAndExit();
      } else if (e.target.closest('[data-cancel-projects]')) {
        cancelEdit();
      }
    });

    async function boot() {
      if (window.BlogAuth?.refreshUser) {
        await BlogAuth.refreshUser();
      }
      try {
        await loadProjects();
      } catch {
        projects = [];
        canEdit = false;
      }
      editing = false;
      render();
    }

    boot();
  }

  document.addEventListener('DOMContentLoaded', initProjects);
})();
