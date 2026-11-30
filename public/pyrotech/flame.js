(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const glyphs = ' .,:;+=*#%@';
  const warm = [
    [76, 13, 15], [130, 21, 21], [189, 29, 27], [237, 48, 31],
    [255, 82, 42], [255, 137, 86], [255, 207, 156],
  ];
  const cool = [
    [21, 37, 94], [29, 66, 160], [38, 99, 224], [57, 143, 255],
    [94, 179, 255], [151, 215, 255], [210, 239, 255],
  ];

  const clamp = value => Math.max(0, Math.min(1, value));
  const smooth = value => {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  };
  const mix = (a, b, t) => a + (b - a) * t;

  function hash(x, y) {
    const seed = Math.imul(x, 1836311903) ^ Math.imul(y, 2971215073);
    return ((Math.imul(seed ^ (seed >>> 16), 0x7feb352d) ^ (seed >>> 7)) >>> 0) / 4294967295;
  }

  function noise(x, y) {
    const left = Math.floor(x);
    const top = Math.floor(y);
    const u = smooth(x - left);
    const v = smooth(y - top);
    return mix(
      mix(hash(left, top), hash(left + 1, top), u),
      mix(hash(left, top + 1), hash(left + 1, top + 1), u),
      v,
    );
  }

  // Move the turbulence upward inside two tapered, independently swaying tongues.
  function heat(x, y, t) {
    if (y <= 0 || y >= .94) return 0;
    const flow = y * 10 - t * 3.3;
    const large = noise(x * 8 + t * .2 + 15, flow);
    const small = noise(x * 25 - t * .4 + 49, flow * 2.25);
    const curl = (large - .5) * (.12 + y * .29);
    const main = (x - (.012 + y * .125 - .12 * Math.sin(y * 7.9 + t * 1.45)) + curl) /
      (.224 * (1 - y) + .045);
    const side = (x - (.01 - y * .42 + .083 * Math.sin(y * 10.2 - t * 1.9)) + curl * .75) /
      (.125 * (1 - y) + .032);
    const core = Math.exp(-main * main * 1.22);
    const tongue = Math.exp(-side * side * 1.55) * (.56 + large * .22);
    const edge = smooth(y / .095) * smooth((.94 - y) / .24);
    const texture = .34 + large * .81 + small * .3;
    return (Math.max(core, tongue) * texture - .045) * edge;
  }

  function makeFire(canvas) {
    const context = canvas.getContext('2d');
    if (!context) return null;

    let width, height, cell, rowHeight;
    let time = 0;
    let color = 0;
    let frame;
    const sparks = Array.from({ length: 40 }, (_, i) => ({
      x: (hash(i + 1, 73) - .5) * .87,
      y: hash(i + 1, 39),
      speed: .11 + hash(i + 1, 13) * .18,
      phase: hash(i + 1, 27) * 8,
    }));

    function render() {
      if (!width || !height) return;
      context.clearRect(0, 0, width, height);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = `600 ${Math.round(cell * 1.46)}px ui-monospace, Menlo, Consolas, monospace`;
      const colors = warm.map((tone, i) => {
        const channels = tone.map((value, channel) => Math.round(mix(value, cool[i][channel], color)));
        return `rgb(${channels.join(',')})`;
      });
      const scale = Math.min(width * .96, height * .83);
      const center = width * .5;
      const floor = height * .94;

      for (let row = 0, py = rowHeight * .5; py < height; row++, py += rowHeight) {
        const y = (floor - py) / (height * .92);
        if (y < 0 || y > .94) continue;
        for (let column = 0, px = cell * .5; px < width; column++, px += cell) {
          const x = (px - center) / scale;
          if (Math.abs(x) > .6) continue;
          const intensity = heat(x, y, time) + (hash(column + 5, row + 11) - .5) * .12;
          if (intensity < .12) continue;
          const tone = clamp((intensity - .09) / .96);
          const glyph = glyphs[Math.min(glyphs.length - 1, 1 + Math.floor(tone * glyphs.length))];
          context.fillStyle = colors[Math.round(tone * (colors.length - 1))];
          context.fillText(glyph, px, py);
        }
      }

      for (const spark of sparks) {
        const rise = (spark.y + time * spark.speed) % 1;
        const alpha = smooth(rise * 5) * smooth((1 - rise) * 5);
        const x = center + scale * (spark.x * (.47 + rise * .55) + .06 * Math.sin(rise * 5 + spark.phase));
        const y = floor - rise * height * .92;
        context.globalAlpha = alpha * .47;
        context.fillStyle = colors[3];
        context.fillText(rise > .65 ? '.' : '+', Math.round(x / cell) * cell, Math.round(y / rowHeight) * rowHeight);
      }
      context.globalAlpha = 1;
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
      cell = Math.max(4.5, Math.min(width, height) / 79);
      rowHeight = cell * 1.68;
      render();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    return {
      play(duration) {
        if (motion.matches) return;
        const start = performance.now();
        let last = -Infinity;
        function animate(now) {
          if (!canvas.isConnected || motion.matches) return;
          const elapsed = Math.max(0, now - start);
          if (now - last >= 1000 / 24 || elapsed >= duration) {
            time = Math.min(elapsed, duration) / 1000;
            color = smooth((elapsed / duration - .1) / .74);
            render();
            last = now;
          }
          if (elapsed < duration) frame = requestAnimationFrame(animate);
        }
        frame = requestAnimationFrame(animate);
      },
      destroy() {
        observer.disconnect();
        cancelAnimationFrame(frame);
      },
    };
  }

  const introCanvas = document.querySelector('[data-flame="intro"]');
  const stageCanvas = document.querySelector('[data-flame="stage"]');
  const intro = document.documentElement.classList.contains('loading') ? makeFire(introCanvas) : null;
  if (intro) intro.play(1490);

  const stage = makeFire(stageCanvas);
  addEventListener('raven:ready', () => {
    if (intro) intro.destroy();
    if (!stage || motion.matches) return;
    const visibility = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      visibility.disconnect();
      stage.play(4580);
    }, { threshold: .25 });
    visibility.observe(stageCanvas);
  }, { once: true });
})();
