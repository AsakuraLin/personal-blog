/**
 * 岸灯 · Steins;Gate 风格特效
 * 世界线变动率 / 打字机 / 粒子 / 视差 / 全息卡 / 光标 / 转场 / 控制台彩蛋
 */
(function () {
  const CONFIG = {
    /** 各页面默认世界线变动率（可自定义） */
    worldlines: {
      'index.html': 1.048596,
      'articles.html': 0.571024,
      'article.html': 1.130426,
      'login.html': 0.337187,
      'register.html': 0.409431,
      'settings.html': 1.048596,
      default: 1.048596
    },
    particleCount: 55,
    typeSpeed: 28,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches
  };

  /* ---------- Console 彩蛋 ---------- */
  function initConsoleEgg() {
    const styleTitle = 'color:#00ffc8;font-size:16px;font-weight:bold;text-shadow:0 0 8px #00ffc8';
    const styleQuote = 'color:#ff4db8;font-size:13px';
    const styleMuted = 'color:#8aa;font-size:11px';
    console.log('%cEl Psy Kongroo', styleTitle);
    console.log('%c「命运石之门的选择，是绝对的。」', styleQuote);
    console.log('%c这是「个人博客页面」的世界线。打开控制台的你，已被观测。', styleMuted);
    console.log(
      '%c提示：顶部变动率可在 js/effects.js 的 CONFIG.worldlines 中自定义。',
      styleMuted
    );
  }

  /* ---------- DOM helpers ---------- */
  function pageKey() {
    const path = location.pathname.split('/').pop() || 'index.html';
    return path || 'index.html';
  }

  function ensureEl(html, parent = document.body) {
    const wrap = document.createElement('div');
    wrap.innerHTML = html.trim();
    const el = wrap.firstElementChild;
    parent.appendChild(el);
    return el;
  }

  /* ---------- 世界线变动率 ---------- */
  function getWorldlineValue() {
    const bar = document.querySelector('[data-worldline]');
    if (bar && bar.dataset.worldline) {
      const n = parseFloat(bar.dataset.worldline);
      if (!Number.isNaN(n)) return n;
    }
    const key = pageKey();
    return CONFIG.worldlines[key] ?? CONFIG.worldlines.default;
  }

  function formatFrac(n) {
    const str = Math.abs(n).toFixed(6);
    const parts = str.split('.');
    return { int: parts[0], frac: parts[1] || '000000' };
  }

  function initWorldline() {
    let bar = document.querySelector('.worldline-bar');
    if (!bar) {
      const header = document.querySelector('.site-header');
      if (!header) return;
      bar = document.createElement('div');
      bar.className = 'worldline-bar';
      bar.innerHTML = `
        <div class="worldline-scan" aria-hidden="true"></div>
        <div class="worldline-inner">
          <span class="worldline-label">世界线变动率 / Divergence Meter</span>
          <span class="worldline-meter" data-worldline-meter>
            <span data-worldline-int>0</span>.<span class="worldline-digits" data-worldline-frac>000000</span>%
          </span>
          <span class="worldline-status">READING…</span>
        </div>
      `;
      header.insertBefore(bar, header.firstChild);
    }

    const base = getWorldlineValue();
    bar.dataset.worldline = String(base);
    const meter = bar.querySelector('[data-worldline-meter]');
    const intEl = bar.querySelector('[data-worldline-int]');
    const fracEl = bar.querySelector('[data-worldline-frac]');
    const status = bar.querySelector('.worldline-status');

    let current = base;
    const jumpFrom = sessionStorage.getItem('shorelight-wl-jump');
    if (jumpFrom) {
      sessionStorage.removeItem('shorelight-wl-jump');
      current = parseFloat(jumpFrom) || base;
    }

    function paint(val) {
      const { int, frac } = formatFrac(val);
      if (intEl) intEl.textContent = int;
      if (fracEl) fracEl.textContent = frac;
    }

    paint(current);

    // 切换页面后轻微跳动到目标值
    if (Math.abs(current - base) > 0.000001 || jumpFrom) {
      meter?.classList.add('is-jumping');
      if (status) status.textContent = 'SHIFTING…';
      const start = current;
      const end = base;
      const t0 = performance.now();
      const dur = 700;
      function tick(now) {
        const p = Math.min(1, (now - t0) / dur);
        const ease = 1 - Math.pow(1 - p, 3);
        const noise = (1 - p) * (Math.random() - 0.5) * 0.012;
        paint(start + (end - start) * ease + noise);
        if (p < 1) requestAnimationFrame(tick);
        else {
          paint(end);
          meter?.classList.remove('is-jumping');
          if (status) status.textContent = 'STABLE';
        }
      }
      requestAnimationFrame(tick);
    } else if (status) {
      status.textContent = 'STABLE';
    }

    // 常态微抖动滚动末几位
    if (!CONFIG.reducedMotion) {
      setInterval(() => {
        if (meter?.classList.contains('is-jumping')) return;
        const jitter = (Math.random() - 0.5) * 0.00004;
        const { int, frac } = formatFrac(base + jitter);
        if (fracEl) {
          const baseFrac = formatFrac(base).frac;
          fracEl.textContent = baseFrac.slice(0, 4) + frac.slice(4);
        }
        if (intEl) intEl.textContent = int;
      }, 80);
    }

    window.ShorelightWorldline = {
      set(value) {
        bar.dataset.worldline = String(value);
        paint(value);
      },
      get: () => parseFloat(bar.dataset.worldline) || base
    };
  }

  /* ---------- 打字机 ---------- */
  function typeText(el, text, speed = CONFIG.typeSpeed) {
    return new Promise((resolve) => {
      if (CONFIG.reducedMotion) {
        el.textContent = text;
        el.classList.add('typewriter-done');
        resolve();
        return;
      }
      el.textContent = '';
      el.classList.add('typewriter-caret');
      let i = 0;
      function step() {
        if (i <= text.length) {
          el.textContent = text.slice(0, i);
          i += 1;
          setTimeout(step, speed + Math.random() * 18);
        } else {
          el.classList.add('typewriter-done');
          resolve();
        }
      }
      step();
    });
  }

  async function initTypewriters() {
    const nodes = [...document.querySelectorAll('[data-typewriter]')];
    for (const el of nodes) {
      const text = el.getAttribute('data-typewriter') || el.textContent.trim();
      el.setAttribute('aria-label', text);
      await typeText(el, text, Number(el.dataset.typeSpeed) || CONFIG.typeSpeed);
    }
  }

  /** 供文章详情动态标题调用 */
  window.ShorelightTypewriter = {
    run(el, text, speed) {
      return typeText(el, text, speed);
    }
  };

  /* ---------- Canvas 粒子 ---------- */
  function initParticles() {
    if (CONFIG.reducedMotion) return;
    if (window.matchMedia('(max-width: 700px)').matches) {
      // 手机降载：更少粒子仍保留氛围
    }

    const canvas = ensureEl('<canvas id="particle-canvas" aria-hidden="true"></canvas>');
    const ctx = canvas.getContext('2d', { alpha: true });
    let w = 0;
    let h = 0;
    let raf = 0;
    const mouse = { x: null, y: null };
    const isMobile = window.matchMedia('(max-width: 700px)').matches;
    const count = isMobile ? 28 : CONFIG.particleCount;

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }

    function themeColors() {
      const dark = document.documentElement.getAttribute('data-theme') === 'dark';
      return dark
        ? ['rgba(62,255,210,0.85)', 'rgba(255,77,184,0.7)', 'rgba(255,197,110,0.55)']
        : ['rgba(15,122,108,0.7)', 'rgba(196,92,38,0.55)', 'rgba(26,77,122,0.5)'];
    }

    const particles = Array.from({ length: count }, () => spawn());

    function spawn() {
      const colors = themeColors();
      return {
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        r: Math.random() * 1.8 + 0.6,
        color: colors[(Math.random() * colors.length) | 0]
      };
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      const colors = themeColors();

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (mouse.x != null) {
          const dx = mouse.x - p.x;
          const dy = mouse.y - p.y;
          const dist = Math.hypot(dx, dy) || 1;
          if (dist < 160) {
            p.vx += (dx / dist) * 0.02;
            p.vy += (dy / dist) * 0.02;
          }
        }
        p.vx *= 0.98;
        p.vy *= 0.98;
        p.x += p.vx + Math.sin(p.y * 0.01) * 0.15;
        p.y += p.vy + Math.cos(p.x * 0.01) * 0.15;

        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        if (p.y < -10) p.y = h + 10;
        if (p.y > h + 10) p.y = -10;

        ctx.beginPath();
        ctx.fillStyle = p.color || colors[0];
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < 110) {
            ctx.strokeStyle = `rgba(0,255,200,${(1 - d / 110) * 0.18})`;
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }
      }
      raf = requestAnimationFrame(draw);
    }

    resize();
    draw();
    window.addEventListener('resize', resize);
    window.addEventListener(
      'mousemove',
      (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
      },
      { passive: true }
    );
    window.addEventListener(
      'mouseleave',
      () => {
        mouse.x = null;
        mouse.y = null;
      },
      { passive: true }
    );

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else raf = requestAnimationFrame(draw);
    });
  }

  /* ---------- 滚动视差 ---------- */
  function initParallax() {
    const layers = [...document.querySelectorAll('[data-parallax]')];
    if (!layers.length || CONFIG.reducedMotion) return;

    let ticking = false;
    function update() {
      const vh = window.innerHeight;
      layers.forEach((el) => {
        const speed = parseFloat(el.dataset.parallax) || 0.15;
        const rect = el.getBoundingClientRect();
        const offset = (rect.top + rect.height / 2 - vh / 2) * -speed;
        el.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0)`;
      });
      ticking = false;
    }

    function onScroll() {
      if (!ticking) {
        requestAnimationFrame(update);
        ticking = true;
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
  }

  /* ---------- 全息卡片倾斜 ---------- */
  function initHologramCards() {
    const cards = document.querySelectorAll('.project.hologram');
    if (!cards.length) return;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!fine || CONFIG.reducedMotion) return;

    cards.forEach((card) => {
      card.addEventListener('mousemove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        const rx = (0.5 - y) * 12;
        const ry = (x - 0.5) * 14;
        card.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-4px)`;
      });
      card.addEventListener('mouseleave', () => {
        card.style.transform = '';
      });
    });
  }

  /* ---------- 自定义准星光标 ---------- */
  function initCursor() {
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!fine || CONFIG.reducedMotion) return;

    document.body.classList.add('has-custom-cursor');
    const root = ensureEl(`
      <div class="cursor-root" aria-hidden="true">
        <div class="cursor-cross"></div>
        <div class="cursor-dot"></div>
      </div>
    `);
    const cross = root.querySelector('.cursor-cross');
    const dot = root.querySelector('.cursor-dot');
    let x = 0;
    let y = 0;
    let cx = 0;
    let cy = 0;

    window.addEventListener(
      'mousemove',
      (e) => {
        x = e.clientX;
        y = e.clientY;
        dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      },
      { passive: true }
    );

    function loop() {
      cx += (x - cx) * 0.22;
      cy += (y - cy) * 0.22;
      cross.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      requestAnimationFrame(loop);
    }
    loop();

    document.addEventListener('mouseover', (e) => {
      const t = e.target;
      if (t.closest('a, button, input, select, textarea, label, [role="button"]')) {
        cross.classList.add('is-hover');
      }
    });
    document.addEventListener('mouseout', (e) => {
      const t = e.target;
      if (t.closest('a, button, input, select, textarea, label, [role="button"]')) {
        cross.classList.remove('is-hover');
      }
    });

    document.addEventListener('mousedown', (e) => {
      const ripple = document.createElement('div');
      ripple.className = 'cursor-ripple';
      ripple.style.left = `${e.clientX}px`;
      ripple.style.top = `${e.clientY}px`;
      root.appendChild(ripple);
      ripple.addEventListener('animationend', () => ripple.remove());
    });
  }

  /* ---------- 页面转场 ---------- */
  function initPageTransition() {
    const overlay = ensureEl(`
      <div class="page-transition" aria-hidden="true">
        <div class="page-transition__shade"></div>
        <div class="page-transition__scan"></div>
        <div class="page-transition__label">WORLD LINE SHIFTING…</div>
      </div>
    `);

    // 进入页面：揭开黑幕
    if (sessionStorage.getItem('shorelight-transition') === '1') {
      sessionStorage.removeItem('shorelight-transition');
      document.body.classList.add('is-worldline-enter');
      overlay.classList.add('is-active', 'is-entering');
      setTimeout(() => {
        overlay.classList.remove('is-active', 'is-entering');
        document.body.classList.remove('is-worldline-enter');
      }, 520);
    }

    if (CONFIG.reducedMotion) return;

    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href]');
      if (!a) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;

      const href = a.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('javascript:')) {
        return;
      }

      let url;
      try {
        url = new URL(href, location.href);
      } catch {
        return;
      }
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search && url.hash) return;

      e.preventDefault();
      const from = getWorldlineValue();
      sessionStorage.setItem('shorelight-wl-jump', String(from));
      sessionStorage.setItem('shorelight-transition', '1');

      overlay.classList.add('is-active', 'is-leaving');
      setTimeout(() => {
        location.href = url.href;
      }, 420);
    });
  }

  /* ---------- Boot ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    initConsoleEgg();
    initWorldline();
    initParticles();
    initParallax();
    initHologramCards();
    // 使用系统默认鼠标样式（不再启用自定义准星）
    initPageTransition();
    initTypewriters();
  });
})();
