(function () {
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const EMPTY = {
    tagline: '点击编辑，填写你的一句话介绍。',
    paragraphs: ['还没有简介内容，登录后点击「编辑」开始自定义。'],
    stats: [
      { value: '—', label: '自定义数据' },
      { value: '—', label: '自定义数据' },
      { value: '—', label: '自定义数据' }
    ],
    portraitMark: '岸'
  };

  function initAbout() {
    const root = document.querySelector('[data-about-root]');
    if (!root) return;

    const status = root.querySelector('[data-about-status]');
    const actions = root.querySelector('[data-about-actions]');
    const view = root.querySelector('[data-about-view]');
    let about = { ...EMPTY };
    let editing = false;
    let canEdit = false;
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

    function renderActions() {
      if (!actions) return;
      if (!canEdit) {
        actions.innerHTML = '';
        return;
      }
      actions.innerHTML = editing
        ? `<button type="button" class="btn btn-primary" data-save-about>保存</button>
           <button type="button" class="btn btn-ghost" data-cancel-about>取消</button>`
        : `<button type="button" class="btn btn-ghost" data-edit-about>编辑</button>`;
    }

    function renderView() {
      const paras = (about.paragraphs || []).filter(Boolean);
      const stats = about.stats || EMPTY.stats;
      view.innerHTML = `
        <div class="about-grid">
          <div class="about-portrait" data-mark="${escapeHtml(about.portraitMark || '岸')}" aria-hidden="true"></div>
          <div class="about-text">
            ${(paras.length ? paras : EMPTY.paragraphs)
              .map((p, i) => `<p ${i === 0 ? 'data-typewriter data-type-speed="22"' : ''}>${escapeHtml(p)}</p>`)
              .join('')}
            <div class="about-stats">
              ${stats
                .map(
                  (s) => `
                <div>
                  <strong>${escapeHtml(s.value || '—')}</strong>
                  <span>${escapeHtml(s.label || '—')}</span>
                </div>`
                )
                .join('')}
            </div>
          </div>
        </div>
      `;
      const mark = view.querySelector('.about-portrait');
      if (mark) {
        const text = String(about.portraitMark || '岸').replace(/\\/g, '').replace(/"/g, '');
        mark.style.setProperty('--portrait-mark', `"${text}"`);
      }

      if (window.ShorelightTypewriter) {
        const tw = view.querySelector('[data-typewriter]');
        if (tw) {
          const text = tw.textContent;
          window.ShorelightTypewriter.run(tw, text, 22);
        }
      }
    }

    function renderEdit() {
      const paras = [...(about.paragraphs || [])];
      while (paras.length < 3) paras.push('');
      const stats = [...(about.stats || [])];
      while (stats.length < 3) stats.push({ value: '', label: '' });

      view.innerHTML = `
        <div class="about-edit">
          <label class="content-field">一句话介绍
            <input data-about-tagline type="text" maxlength="80" value="${escapeHtml(about.tagline || '')}" placeholder="显示在标题旁的简介" />
          </label>
          <label class="content-field">头像角标字（1–2 字）
            <input data-about-mark type="text" maxlength="2" value="${escapeHtml(about.portraitMark || '岸')}" />
          </label>
          <label class="content-field">简介段落 1
            <textarea data-about-p rows="2" maxlength="500">${escapeHtml(paras[0] || '')}</textarea>
          </label>
          <label class="content-field">简介段落 2
            <textarea data-about-p rows="2" maxlength="500">${escapeHtml(paras[1] || '')}</textarea>
          </label>
          <label class="content-field">简介段落 3
            <textarea data-about-p rows="2" maxlength="500">${escapeHtml(paras[2] || '')}</textarea>
          </label>
          <div class="about-stats-edit">
            ${[0, 1, 2]
              .map(
                (i) => `
              <div class="about-stat-fields">
                <label class="content-field">数据 ${i + 1}
                  <input data-about-stat-value type="text" maxlength="12" value="${escapeHtml(stats[i]?.value || '')}" placeholder="如 3+" />
                </label>
                <label class="content-field">说明
                  <input data-about-stat-label type="text" maxlength="24" value="${escapeHtml(stats[i]?.label || '')}" placeholder="如 年前端实践" />
                </label>
              </div>`
              )
              .join('')}
          </div>
        </div>
      `;
    }

    function render() {
      const desc = root.querySelector('[data-about-tagline-view]');
      if (desc && !editing) {
        if (!canEdit) {
          desc.textContent = '登录后开始编辑';
        } else {
          desc.textContent = about.tagline || '点击「编辑」填写一句话介绍';
        }
      }
      if (editing) renderEdit();
      else renderView();
      renderActions();
    }

    function collect() {
      const tagline = view.querySelector('[data-about-tagline]')?.value.trim() || '';
      const portraitMark = view.querySelector('[data-about-mark]')?.value.trim() || '岸';
      const paragraphs = [...view.querySelectorAll('[data-about-p]')]
        .map((el) => el.value.trim())
        .filter(Boolean);
      const values = [...view.querySelectorAll('[data-about-stat-value]')];
      const labels = [...view.querySelectorAll('[data-about-stat-label]')];
      const stats = values.map((el, i) => ({
        value: el.value.trim(),
        label: labels[i]?.value.trim() || ''
      }));
      return { tagline, portraitMark, paragraphs, stats };
    }

    async function loadAbout() {
      const data = await fetch('/api/about', { headers: authHeaders() }).then((r) => r.json());
      const raw = data.about || {};
      const hasContent = raw.tagline || (raw.paragraphs || []).some((p) => String(p || '').trim());
      about = hasContent ? raw : { ...EMPTY, ...raw, stats: raw.stats?.length ? raw.stats : EMPTY.stats };
      canEdit = !!data.canEdit;
      return data;
    }

    async function save() {
      if (!canEdit || !editing || saving) return;
      saving = true;
      setStatus('保存中…');
      try {
        const payload = collect();
        const data = await BlogAuth.api('/api/about', {
          method: 'PUT',
          body: JSON.stringify({ about: payload })
        });
        about = data.about || payload;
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

    root.addEventListener('click', async (e) => {
      if (e.target.closest('[data-edit-about]')) {
        if (!canEdit) return;
        editing = true;
        setStatus('编辑的是你自己的简介，保存后访客也能看到');
        render();
      } else if (e.target.closest('[data-save-about]')) {
        save();
      } else if (e.target.closest('[data-cancel-about]')) {
        editing = false;
        try {
          await loadAbout();
        } catch {
          /* keep */
        }
        setStatus('');
        render();
      }
    });

    async function boot() {
      if (window.BlogAuth?.refreshUser) {
        await BlogAuth.refreshUser();
      }
      try {
        await loadAbout();
      } catch {
        about = { ...EMPTY };
        canEdit = false;
      }
      editing = false;
      render();
    }

    boot();
  }

  document.addEventListener('DOMContentLoaded', initAbout);
})();
