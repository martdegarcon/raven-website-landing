(() => {
  const target = document.querySelector('[data-raven-idle]');
  const scene = document.querySelector('.cv-cinematic canvas');
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const glyphs = '.:+*=#%@';
  const palette = ['#333741', '#515661', '#737986', '#9299a7', '#afb6c3', '#d5dbe6'];
  const grid = { width: 92, height: 70 };
  const reference = { width: 176, height: 99, columns: 10, frames: 158, fps: 30 };
  const flightEnd = reference.frames * 1000 / reference.fps;
  const perchRevealTime = 720;
  const revealStart = flightEnd + perchRevealTime + 120;
  const revealTime = 700;
  const foldedWingOpacity = .39;
  const fullFlight = root.classList.contains('cv-intro');
  const clamp = value => Math.min(1, Math.max(0, value));
  const ease = value => {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  };
  const mix = (a, b, t) => a + (b - a) * t;

  async function load(url) {
    const image = new Image();
    image.src = url;
    await image.decode();
    const buffer = document.createElement('canvas');
    buffer.width = image.width;
    buffer.height = image.height;
    const context = buffer.getContext('2d');
    context.drawImage(image, 0, 0);
    return context;
  }

  function sample(context, left, width, height, minimum) {
    const {data} = context.getImageData(left, 0, width, height);
    const points = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const alpha = data[i + 3] / 255;
        if (alpha < .29) continue;
        const shade = (data[i] * .24 + data[i + 1] * .58 + data[i + 2] * .18) / 255;
        const grain = ((x * 37 + y * 19 + x * y % 17) % 41) / 40;
        const light = Math.min(.99, (minimum + shade * 1.5 + grain * .16) * (.72 + alpha * .28));
        points.push({x,y,glyph:glyphs[Math.floor(light * glyphs.length)],color:palette[Math.floor(light * palette.length)]});
      }
    }
    return points;
  }

  function release() {
    clearTimeout(window.cvIntroFallback);
    root.classList.remove('cv-intro');
    document.querySelector('.cv-cinematic')?.remove();
    window.setTimeout(() => root.classList.remove('cv-releasing'), 750);
  }

  function fit(canvas) {
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(bounds.width * ratio);
    const height = Math.round(bounds.height * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const context = canvas.getContext('2d');
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, bounds.width, bounds.height);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    return { context, bounds };
  }

  function plot(context, points, pose, opacity, font, reveal) {
    if (opacity <= 0) return;
    context.globalAlpha = opacity;
    context.font = `600 ${Math.max(2, font)}px ui-monospace, Menlo, Consolas, monospace`;
    for (const point of points) {
      if (reveal) {
        const visibility = reveal(point.x, point.y);
        if (visibility <= 0) continue;
        context.globalAlpha = opacity * visibility;
      }
      const [x, y] = pose(point.x, point.y);
      context.fillStyle = point.color;
      context.fillText(point.glyph, x, y);
    }
    context.globalAlpha = 1;
  }

  Promise.all([
    load('/cv/raven-idle.png'),
    load('/cv/raven-branch.png'),
    fullFlight ? load('/cv/raven-reference-motion.png').catch(() => null) : null,
    load('/cv/raven-wing-pair.png').catch(() => null),
  ]).then(([bird, branch, rig, wing]) => {
    const perched = sample(bird, 0, 67, 58, .23);
    const perch = sample(branch, 0, 88, 14, .13);
    const foldedWing = wing ? sample(wing, 0, 88, 71, .22).map(point => {
      const wingX = point.x-35, wingY = point.y-31;
      const along = .866*wingX - .5*wingY;
      const across = .5*wingX + .866*wingY;
      const foldedX = .866*along*.46 + .5*across*.23;
      const foldedY = -.5*along*.46 + .866*across*.23;
      const cos = Math.cos(1.1), sin = Math.sin(1.1);
      const dx = foldedX*cos - foldedY*sin;
      const dy = foldedX*sin + foldedY*cos;
      return {...point,x:30+dx,y:18+dy};
    }) : [];
    const frames = rig?.getImageData(0, 0, rig.canvas.width, rig.canvas.height);
    let cinematic = Boolean(frames && root.classList.contains('cv-intro') && !motion.matches);
    let onScreen = true;
    let frame = 0;
    let start;
    let idleStart;
    let lastFrame = -Infinity;

    function drawPerch(context, left, top, cell, line, t, appearance = 1) {
      plot(context, perch, (x,y) => [left+(2+x)*cell,top+(54+y)*line], .83 * ease(appearance / .46), cell*1.55);
      // Bring the ASCII silhouette in from the feet, with overlapping fades
      // so the rows appear gradually and the feet stay on the branch.
      const reveal = appearance < 1
        ? (x,y) => {
            const delay = .10 + .37 * (1 - clamp(y / 56)) + .07 * (1 + Math.sin(x*.71 + y*.41)) / 2;
            return ease((appearance - delay) / .46);
          }
        : null;
      // Hold between glances. The head turns around the neck while feet and
      // tail stay planted, and the eye closes briefly at the end of a glance.
      const phase = t % 9.7;
      const down = ease((phase - 1.45) / .38) - ease((phase - 2.25) / .58);
      const up = ease((phase - 5.8) / .64) - ease((phase - 7.12) / .75);
      const blink = Math.abs(phase - 2.76) < .075 || Math.abs(phase - 8.22) < .065;
      const pitch = -.15 * down + .108 * up;
      const shift = 1.05 * down - .9 * up;
      const feather = .34 * (ease((phase - 4.2) / .7) - ease((phase - 4.98) / .8));

      function pose(x, y) {
        const neck = 1 - ease((y - 7) / 18);
        const angle = pitch * neck;
        const dx = x - 21;
        const dy = y - 15;
        const shoulder = Math.max(0,1 - Math.hypot((x-33)/20,(y-26)/15));
        return [
          left+(32+dx*Math.cos(angle)-dy*Math.sin(angle)+shift*neck)*cell,
          top+(19+dx*Math.sin(angle)+dy*Math.cos(angle)-feather*shoulder)*line,
        ];
      }
      plot(context, perched, pose, 1, cell*1.55, reveal);
      plot(context, foldedWing, pose, foldedWingOpacity, cell*1.55, reveal);
      const [eyeX,eyeY] = pose(13.1,3.1);
      context.globalAlpha = (blink ? .55 : .78) * (reveal?.(13.1,3.1) ?? 1);
      context.fillStyle = blink ? palette[0] : '#a3a9b5';
      context.fillText(blink ? '–' : '·',eyeX,eyeY);
      context.globalAlpha = 1;
    }

    function update(now) {
      const { context, bounds } = fit(cinematic ? scene : target);
      const goal = target.getBoundingClientRect();
      const cell = goal.width / grid.width;
      const line = goal.height / grid.height;
      if (!cinematic) {
        drawPerch(context, 0, 0, cell, line, motion.matches ? 0 : (now - (idleStart ?? now)) / 1000);
        return;
      }

      const t = now - (start ?? now);
      if (t >= flightEnd) {
        if (t >= revealStart) root.classList.add('cv-releasing');
        drawPerch(context, goal.left, goal.top, cell, line, 0, clamp((t - flightEnd) / perchRevealTime));
        if (t < revealStart + revealTime) return;
        cinematic = false;
        idleStart = now;
        release();
        update(now);
        return;
      }

      const progress = clamp(t / flightEnd);

      const index = Math.min(reference.frames - 1, Math.floor(t * reference.fps / 1000));
      const originX = index % reference.columns * reference.width;
      const originY = Math.floor(index / reference.columns) * reference.height;
      const widthScale = bounds.width / reference.width;
      const heightScale = bounds.height / reference.height;
      // Keep the original shot composition. Wide frames fill the scene, and
      // portrait screens push in on the foreground wing as it sweeps past.
      const push = bounds.width < bounds.height ? ease((progress - .75) / .21) : 1;
      const step = mix(Math.min(widthScale,heightScale),Math.max(widthScale,heightScale),push);
      const left = (bounds.width - reference.width * step) / 2;
      const top = (bounds.height - reference.height * step) / 2;
      context.font = `600 ${Math.max(2, step * 1.48)}px ui-monospace, Menlo, Consolas, monospace`;
      for (let y = 0; y < reference.height; y++) {
        for (let x = 0; x < reference.width; x++) {
          const light = frames.data[((originY + y) * frames.width + originX + x) * 4];
          if (light < 21) continue;
          const grain = ((x * 37 + y * 19 + x * y % 17) % 41) / 40;
          const tone = light / 255 * (.7 + grain * .29);
          const px = left + x * step;
          const py = top + y * step;
          context.fillStyle = palette[Math.floor(tone * palette.length)];
          context.fillText(glyphs[Math.floor(tone * glyphs.length)], px + step/2, py + step/2);
        }
      }
    }

    function tick(now) {
      frame = 0;
      if (document.hidden) return;
      if (start === undefined) start = now;
      if (now-lastFrame > 1000/30) {
        update(now);
        lastFrame = now;
      }
      if (!motion.matches && (cinematic || onScreen)) frame = requestAnimationFrame(tick);
    }

    function sync() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (motion.matches && cinematic) {
        cinematic = false;
        release();
      }
      if (motion.matches) update(performance.now());
      else if (!document.hidden && (onScreen || cinematic)) frame = requestAnimationFrame(tick);
    }

    if (cinematic) clearTimeout(window.cvIntroFallback);
    else {
      release();
      idleStart = performance.now();
    }
    const resize = new ResizeObserver(() => update(performance.now()));
    resize.observe(target);
    const intersection = new IntersectionObserver(entries => {
      onScreen = entries[0].isIntersecting;
      sync();
    });
    intersection.observe(target);
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    sync();
  }).catch(release);
})();
