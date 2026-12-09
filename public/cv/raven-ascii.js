(() => {
  const canvas = document.querySelector('[data-raven-idle]');
  const context = canvas?.getContext('2d');
  if (!context) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const skipEntrance = Boolean(location.hash);
  const glyphs = '.:+*=#%@';
  const palette = ['#333741', '#515661', '#737986', '#9299a7', '#afb6c3', '#d5dbe6'];
  const width = 92;
  const height = 70;
  let cell, line, visible = false;
  let frame = 0;
  let lastDraw = -Infinity;
  let started = null;

  async function sample(url, minLight) {
    const image = new Image();
    image.src = url;
    await image.decode();
    const buffer = document.createElement('canvas');
    buffer.width = image.width;
    buffer.height = image.height;
    const source = buffer.getContext('2d');
    source.drawImage(image, 0, 0);
    const pixels = source.getImageData(0, 0, buffer.width, buffer.height).data;
    const points = [];
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) {
        const i = (y * image.width + x) * 4;
        const alpha = pixels[i + 3] / 255;
        if (alpha < .30) continue;
        const value = (pixels[i] * .23 + pixels[i + 1] * .57 + pixels[i + 2] * .2) / 255;
        const grain = ((x * 37 + y * 19 + x * y % 17) % 41) / 40;
        const light = Math.min(.99, (minLight + value * 1.5 + grain * .16) * (.72 + alpha * .28));
        points.push({ x, y, grain, glyph: glyphs[Math.floor(light * glyphs.length)], color: palette[Math.floor(light * palette.length)] });
      }
    }
    return points;
  }

  Promise.all([sample('/cv/raven-idle.png', .23), sample('/cv/raven-branch.png', .13)]).then(([bird, branch]) => {
    function draw(now) {
      if (!cell || !line) return;
      const still = motion.matches;
      const seconds = still ? 0 : (now - started) / 1000;
      const t = Math.max(0, seconds);
      const breath = Math.sin(t * 1.9);
      const look = Math.pow(Math.max(0, Math.sin(t * .81 - .85)), 4);
      const nod = Math.pow(Math.max(0, Math.sin(t * .53 - 1.8)), 8);
      context.clearRect(0, 0, width * cell, height * line);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = `600 ${Math.max(4, cell * 1.55)}px ui-monospace, Menlo, Consolas, monospace`;

      for (const point of branch) {
        context.globalAlpha = .83;
        context.fillStyle = point.color;
        context.fillText(point.glyph, (2 + point.x) * cell, (54 + point.y) * line);
      }
      for (const {x, y, grain, glyph, color} of bird) {
        const reveal = still || skipEntrance ? 1 : Math.max(0, Math.min(1, (t - grain * .42) / .52));
        if (reveal <= 0) continue;
        const head = Math.pow(Math.max(0, 1 - y / 25), 1.45);
        const torso = Math.max(0, 1 - y / 51);
        const offsetX = head * (look * 3.5 - nod * 1.35) + torso * breath * .20;
        const offsetY = head * (nod * 3.3 - look * 1.2) + torso * breath * .46;
        context.globalAlpha = reveal;
        context.fillStyle = color;
        context.fillText(glyph, (11 + x + offsetX + (1 - reveal) * 1.8) * cell, (4 + y + offsetY) * line);
      }
      context.globalAlpha = 1;
    }

    function loop(now) {
      frame = 0;
      if (!visible || motion.matches || document.hidden) return;
      if (started === null) started = now;
      if (now - lastDraw >= 1000 / 24) {
        draw(now);
        lastDraw = now;
      }
      frame = requestAnimationFrame(loop);
    }

    function sync() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (visible && !motion.matches && !document.hidden) frame = requestAnimationFrame(loop);
      else if (motion.matches) draw(performance.now());
    }

    function resize() {
      const { width: w, height: h } = canvas.getBoundingClientRect();
      if (!w || !h) return;
      const ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      cell = w / width;
      line = h / height;
      draw(started ?? 0);
    }

    const size = new ResizeObserver(resize);
    size.observe(canvas);
    const visibility = new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      sync();
    });
    visibility.observe(canvas);
    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    resize();
  }).catch(() => {});
})();
