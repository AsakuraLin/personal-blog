/**
 * 头像裁剪：选择图片后拖动/缩放截取圆形区域
 */
(function () {
  const OUTPUT_SIZE = 256;

  function createModal() {
    const root = document.createElement('div');
    root.className = 'crop-overlay';
    root.hidden = true;
    root.innerHTML = `
      <div class="crop-dialog" role="dialog" aria-modal="true" aria-labelledby="crop-title">
        <h2 id="crop-title">裁剪头像</h2>
        <p class="crop-hint">拖动图片调整位置，滚轮或滑块缩放，圆形内为最终头像</p>
        <div class="crop-stage" data-stage>
          <img data-crop-img alt="待裁剪图片" draggable="false" />
          <div class="crop-mask" aria-hidden="true"></div>
        </div>
        <label class="crop-zoom">
          <span>缩放</span>
          <input type="range" data-zoom min="1" max="3" step="0.01" value="1" />
        </label>
        <div class="crop-actions">
          <button type="button" class="btn btn-ghost" data-cancel>取消</button>
          <button type="button" class="btn btn-primary" data-confirm>确认裁剪</button>
        </div>
      </div>
    `;
    document.body.appendChild(root);
    return root;
  }

  function openCropper(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('请选择图片文件'));
        return;
      }

      const root = document.querySelector('.crop-overlay') || createModal();
      const stage = root.querySelector('[data-stage]');
      const img = root.querySelector('[data-crop-img]');
      const zoomInput = root.querySelector('[data-zoom]');
      const btnCancel = root.querySelector('[data-cancel]');
      const btnConfirm = root.querySelector('[data-confirm]');

      const objectUrl = URL.createObjectURL(file);
      let naturalW = 0;
      let naturalH = 0;
      let baseScale = 1;
      let scale = 1;
      let offsetX = 0;
      let offsetY = 0;
      let dragging = false;
      let lastX = 0;
      let lastY = 0;
      let settled = false;

      function cleanup(result, isError) {
        if (settled) return;
        settled = true;
        root.hidden = true;
        URL.revokeObjectURL(objectUrl);
        img.removeAttribute('src');
        stage.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        stage.removeEventListener('wheel', onWheel);
        btnCancel.removeEventListener('click', onCancel);
        btnConfirm.removeEventListener('click', onConfirm);
        zoomInput.removeEventListener('input', onZoom);
        document.removeEventListener('keydown', onKey);
        if (isError) reject(result);
        else resolve(result);
      }

      function stageSize() {
        return stage.clientWidth;
      }

      function cropRadius() {
        return stageSize() * 0.38;
      }

      function applyTransform() {
        const w = naturalW * baseScale * scale;
        const h = naturalH * baseScale * scale;
        img.style.width = `${w}px`;
        img.style.height = `${h}px`;
        img.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
      }

      function clampOffset() {
        const size = stageSize();
        const r = cropRadius();
        const w = naturalW * baseScale * scale;
        const h = naturalH * baseScale * scale;
        const cx = size / 2;
        const cy = size / 2;

        // 保证圆形裁剪区始终被图片覆盖
        const minX = cx + r - w;
        const maxX = cx - r;
        const minY = cy + r - h;
        const maxY = cy - r;
        offsetX = Math.min(maxX, Math.max(minX, offsetX));
        offsetY = Math.min(maxY, Math.max(minY, offsetY));
      }

      function fitImage() {
        const size = stageSize();
        const r = cropRadius();
        const cover = (r * 2) / Math.min(naturalW, naturalH);
        baseScale = cover;
        scale = 1;
        zoomInput.min = '1';
        zoomInput.max = '3';
        zoomInput.value = '1';
        const w = naturalW * baseScale;
        const h = naturalH * baseScale;
        offsetX = (size - w) / 2;
        offsetY = (size - h) / 2;
        clampOffset();
        applyTransform();
      }

      function onPointerDown(e) {
        if (e.button != null && e.button !== 0) return;
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        stage.setPointerCapture?.(e.pointerId);
        stage.classList.add('is-dragging');
      }

      function onPointerMove(e) {
        if (!dragging) return;
        offsetX += e.clientX - lastX;
        offsetY += e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        clampOffset();
        applyTransform();
      }

      function onPointerUp() {
        dragging = false;
        stage.classList.remove('is-dragging');
      }

      function onWheel(e) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.06 : 0.06;
        const next = Math.min(3, Math.max(1, scale + delta));
        zoomAround(next, e.clientX, e.clientY);
      }

      function zoomAround(nextScale, clientX, clientY) {
        const rect = stage.getBoundingClientRect();
        const px = clientX - rect.left;
        const py = clientY - rect.top;
        const prev = scale;
        const imgX = (px - offsetX) / (baseScale * prev);
        const imgY = (py - offsetY) / (baseScale * prev);
        scale = nextScale;
        zoomInput.value = String(scale);
        offsetX = px - imgX * baseScale * scale;
        offsetY = py - imgY * baseScale * scale;
        clampOffset();
        applyTransform();
      }

      function onZoom() {
        const rect = stage.getBoundingClientRect();
        zoomAround(Number(zoomInput.value), rect.left + rect.width / 2, rect.top + rect.height / 2);
      }

      function onCancel() {
        cleanup(null, false);
      }

      function onKey(e) {
        if (e.key === 'Escape') onCancel();
      }

      async function onConfirm() {
        try {
          const blob = await exportCrop();
          cleanup(blob, false);
        } catch (err) {
          cleanup(err, true);
        }
      }

      function exportCrop() {
        return new Promise((res, rej) => {
          const size = stageSize();
          const r = cropRadius();
          const cx = size / 2;
          const cy = size / 2;

          // 裁剪圆在图片自然坐标中的包围盒
          const left = (cx - r - offsetX) / (baseScale * scale);
          const top = (cy - r - offsetY) / (baseScale * scale);
          const side = (r * 2) / (baseScale * scale);

          const canvas = document.createElement('canvas');
          canvas.width = OUTPUT_SIZE;
          canvas.height = OUTPUT_SIZE;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          ctx.beginPath();
          ctx.arc(OUTPUT_SIZE / 2, OUTPUT_SIZE / 2, OUTPUT_SIZE / 2, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();

          ctx.drawImage(img, left, top, side, side, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

          canvas.toBlob(
            (blob) => {
              if (!blob) rej(new Error('裁剪失败'));
              else res(blob);
            },
            'image/png',
            0.92
          );
        });
      }

      img.onload = () => {
        naturalW = img.naturalWidth;
        naturalH = img.naturalHeight;
        root.hidden = false;
        requestAnimationFrame(() => {
          fitImage();
        });
      };
      img.onerror = () => cleanup(new Error('图片加载失败'), true);
      img.src = objectUrl;

      stage.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      stage.addEventListener('wheel', onWheel, { passive: false });
      btnCancel.addEventListener('click', onCancel);
      btnConfirm.addEventListener('click', onConfirm);
      zoomInput.addEventListener('input', onZoom);
      document.addEventListener('keydown', onKey);
    });
  }

  window.AvatarCrop = { open: openCropper };
})();
