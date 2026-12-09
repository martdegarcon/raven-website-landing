(() => {
  const canvas = document.querySelector('[data-raven]');
  if (!canvas || !document.documentElement.classList.contains('loading')) return;

  const context = canvas.getContext('2d');
  if (!context) return;

  const columns = 144;
  const rows = 81;
  const frames = 160;
  const duration = 4850;
  const glyphs = '.:+*=#%@';
  const colors = ['#44444a', '#6c6c73', '#9c9ca5', '#c0c0c9', '#dcdce4', '#f1f1f5'];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const sheet = new Image();
  sheet.src = '/cv/raven-landing.png';

  sheet.decode().then(() => {
    if (!canvas.isConnected || motion.matches || !document.documentElement.classList.contains('loading')) return;
    const buffer = document.createElement('canvas');
    buffer.width = sheet.naturalWidth;
    buffer.height = sheet.naturalHeight;
    const source = buffer.getContext('2d');
    if (!source) return;
    source.drawImage(sheet, 0, 0);
    const { data } = source.getImageData(0, 0, buffer.width, buffer.height);
    let frame = 0;
    let width, height;

    function draw() {
      if (!width || !height) return;
      const dx = width / columns;
      const dy = height / rows;
      const originX = frame % 10 * columns;
      const originY = Math.floor(frame / 10) * rows;
      context.clearRect(0, 0, width, height);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = `600 ${Math.max(3, dx * 1.57)}px ui-monospace, Menlo, Consolas, monospace`;

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < columns; x++) {
          const light = data[((originY + y) * buffer.width + originX + x) * 4];
          if (light < 22) continue;
          // Seed the grain in grid space so it stays stable as the silhouette moves.
          const grain = (x * 31 + y * 19 + x * y % 17) % 29 / 28;
          const density = light / 255;
          const texture = density * (.62 + grain * .38);
          context.fillStyle = colors[Math.min(colors.length - 1, Math.floor(texture * colors.length))];
          const glyph = glyphs[Math.min(glyphs.length - 1, Math.floor(texture * glyphs.length))];
          context.fillText(glyph, (x + .5) * dx, (y + .5) * dy);
        }
      }
    }

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      if (!width || !height) return;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    const start = performance.now();
    function animate(now) {
      if (!canvas.isConnected || motion.matches) return;
      const next = Math.min(frames - 1, Math.floor(Math.max(0, now - start) * frames / duration));
      if (frame !== next) {
        frame = next;
        draw();
      }
      if (next < frames - 1) requestAnimationFrame(animate);
    }
    requestAnimationFrame(animate);
    addEventListener('raven:ready', () => observer.disconnect(), { once: true });
    canvas.dispatchEvent(new Event('raven:flight'));
  }).catch(() => {
    // The title and document transition are managed independently of the artwork.
  });
})();
