(() => {
  const canvas = document.querySelector('[data-raven-idle]');
  const context = canvas?.getContext('2d');
  if (!context) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const skipEntrance = Boolean(location.hash);
  const glyphs = '.:+*=#%@';
  const palette = ['#333741', '#515661', '#737986', '#9299a7', '#afb6c3', '#d5dbe6'];
  const width = 92;
  const approachDuration = 1.6;
  const touchdown = 3.08;
  const clamp = value => Math.min(1, Math.max(0, value));
  const ease = value => {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  };
  const mix = (a, b, t) => a + (b - a) * t;
  const height = 70;
  let cell, line, visible = false;
  let frame = 0;
  let lastDraw = -Infinity;
  let started = null;

  async function sample(url, minLight, threshold = 0) {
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
        if (value < threshold) continue;
        const grain = ((x * 37 + y * 19 + x * y % 17) % 41) / 40;
        const light = Math.min(.99, (minLight + value * 1.5 + grain * .16) * (.72 + alpha * .28));
        points.push({ x, y, glyph: glyphs[Math.floor(light * glyphs.length)], color: palette[Math.floor(light * palette.length)] });
      }
    }
    return points;
  }

  async function loadApproach() {
    const data = await sample('/cv/raven-approach.png', 0, 48 / 255);
    const frames = Array.from({ length: 48 }, () => []);
    for (const {x, y, glyph, color} of data) {
      frames[Math.floor(y / 32) * 8 + Math.floor(x / 48)].push({x:x % 48 - 24,y:y % 32 - 16,glyph,color});
    }
    return frames;
  }

  // Wing coordinates are relative to the shoulder. They fold into the body as the feet reach the branch.
  const feathers = [];
  for (let x = 0; x < 35; x++) {
    const reach = x / 35;
    for (let y = 0; y < 14; y++) {
      const upper = reach * 2 + reach * reach * 8;
      const lower = upper + Math.sin(Math.PI * (.13 + reach * .87)) * 8.6;
      if (y < upper || y > lower || ((x + y * 3) % 11 === 0 && y - upper > 2)) continue;
      const shade = Math.min(4, (x * 7 + y * 11) % 6);
      feathers.push({ x, y: y - 5, glyph: glyphs[3 + shade], color: palette[shade + 1] });
    }
  }

  Promise.all([
    sample('/cv/raven-idle.png', .23),
    sample('/cv/raven-branch.png', .13),
    skipEntrance || motion.matches ? null : loadApproach().catch(() => null),
  ]).then(([bird, branch, approach]) => {
    function dot(point, x, y, opacity) {
      context.globalAlpha = opacity;
      context.fillStyle = point.color;
      context.fillText(point.glyph, x * cell, y * line);
    }

    function draw(now) {
      if (!cell || !line) return;
      const seconds = motion.matches ? 0 : Math.max(0, (now - (started ?? now)) / 1000);
      const t = seconds + (motion.matches || skipEntrance || !approach ? touchdown : 0);
      const idle = Math.max(0, t - touchdown);
      const settle = ease((t - 2.70) / .38);
      const breath = Math.sin(idle * 1.9) * settle;
      const look = Math.max(0, Math.sin(idle * .81 - .85)) ** 4;
      const nod = Math.max(0, Math.sin(idle * .53 - 1.8)) ** 8;
      const advance = ease((t - 1.28) / 1.76);
      const appear = ease((t - 1.27) / .33);
      const turn = (1 - advance) * -.53;
      const size = mix(.48, 1, advance);
      const x = mix(63, 41, advance);
      const y = mix(27, 31, advance) - Math.sin(advance * Math.PI) * 5;
      const flap = Math.sin((t - 1.28) * 14) * (1 - ease((t - 2.02) / .65));
      const wings = 1 - ease((t - 2.38) / .68);
      const feet = ease((t - 2.02) / .63);
      context.clearRect(0, 0, width * cell, height * line);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = `600 ${Math.max(4, cell * 1.55)}px ui-monospace, Menlo, Consolas, monospace`;

      for (const point of branch) dot(point, 2 + point.x, 54 + point.y, .83);

      if (t < approachDuration && approach) {
        const progress = clamp(t / approachDuration);
        const silhouette = approach[Math.min(47, Math.floor(progress * 48))];
        const opacity = ease(t / .26) * (1 - appear);
        for (const point of silhouette) {
          dot(point, mix(83, 61, progress) + point.x * .76, mix(13, 27, progress) + point.y * .76, opacity);
        }
      }
      if (appear <= 0) return;

      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const pose = (px, py) => [x + size * (px * cos - py * sin), y + size * (px * sin + py * cos)];
      function wing(side, opacity) {
        if (wings <= 0) return;
        const hinge = (side > 0 ? -.55 : .58) + flap * .55;
        for (const point of feathers) {
          const span = point.x * wings;
          const offset = point.y * wings;
          const [wx, wy] = pose(3 + side * span * Math.cos(hinge), -3 + span * Math.sin(hinge) + offset);
          dot(point, wx, wy, appear * opacity * Math.min(1, wings * 2.5));
        }
      }
      wing(-1, .70);
      for (const point of bird) {
        const {x: bx, y: by} = point;
        const head = Math.max(0, 1 - by / 25) ** 1.45;
        const torso = Math.max(0, 1 - by / 51);
        const tucked = bx < 39 ? Math.max(0, (by - 43) / 12) * (1 - feet) : 0;
        const [px, py] = pose(
          bx - 30 + head * (look * 3.5 - nod * 1.35) + torso * breath * .20,
          by - 27 + head * (nod * 3.3 - look * 1.2) + torso * breath * .46 - tucked * 8,
        );
        dot(point, px, py, appear);
      }
      wing(1, .82);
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
