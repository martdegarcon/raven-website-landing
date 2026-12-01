(() => {
  const canvas = document.querySelector('[data-raven]');
  if (!canvas || (canvas.dataset.raven === 'intro' && !document.documentElement.classList.contains('loading'))) return;

  const context = canvas.getContext('2d');
  const mask = document.createElement('canvas');
  const grid = mask.getContext('2d', { willReadFrequently: true });
  if (!context || !grid) return;

  const cover = canvas.dataset.raven === 'cover';
  const palette = ['#292e3e', '#4a526d', '#687491', '#96a4c3', '#c1cee8', '#e4eaff'];
  const glyphs = ['.', ':', '+', '=', '*', '#', '@'];
  const wing = new Path2D('M -9 2 C -43 -3 -51 -29 -73 -50 C -107 -82 -148 -71 -188 -96 C -174 -64 -143 -53 -125 -46 L -157 -58 Q -147 -38 -109 -29 L -142 -37 Q -124 -18 -92 -17 L -119 -21 Q -98 -5 -73 -7 L -90 -9 Q -70 4 -50 2 Q -29 13 -9 2 Z');
  const farWing = new Path2D('M -8 1 C 7 -28 26 -46 44 -56 C 82 -74 111 -69 147 -87 Q 135 -60 99 -48 L 128 -58 Q 110 -37 80 -32 L 105 -38 Q 88 -22 62 -20 L 80 -24 Q 63 -9 40 -9 L 53 -13 Q 38 3 -8 16 Z');
  const tail = new Path2D('M -30 -2 Q -52 7 -80 20 L -110 53 L -73 41 L -96 62 L -60 43 L -76 61 Q -46 48 -19 13 Z');
  const flying = new Path2D('M -51 6 Q -34 -13 -8 -13 Q 13 -13 22 -22 Q 36 -39 52 -29 Q 58 -25 59 -20 Q 71 -20 81 -12 L 61 -11 Q 55 -1 50 1 C 22 21 -20 25 -51 6 Z');
  const perched = new Path2D('M -58 26 Q -44 10 -26 -8 Q -22 -26 -8 -38 Q 0 -57 18 -57 Q 36 -57 45 -43 Q 58 -40 70 -27 L 47 -31 Q 44 -26 41 -23 Q 44 3 20 19 Q 6 29 -16 24 L -59 48 L -47 34 L -71 47 Z');
  const mantle = new Path2D('M -47 24 Q -20 -11 -4 -23 Q 11 -32 23 -16 Q 16 9 -3 17 Z');

  let width, height, cell;
  function paint(path, light) {
    grid.fillStyle = `rgb(${light},${light},${light})`;
    grid.fill(path);
  }

  function stroke(x1, y1, x2, y2, light, weight = 2) {
    grid.strokeStyle = `rgb(${light},${light},${light})`;
    grid.lineWidth = weight;
    grid.beginPath();
    grid.moveTo(x1, y1);
    grid.lineTo(x2, y2);
    grid.stroke();
  }

  function birdAt(t) {
    const flight = Math.min(t / 1.54, 1);
    const landing = Math.max(0, Math.min(1, (t - 1.54) / .32));
    const perchedNow = !cover && landing >= .72;
    const pose = cover ? 1.06 : t;
    const size = Math.min(width / (cover ? 440 : 480), height / (cover ? 295 : 455));
    const x = cover ? width * .55 : width * (.5 + (.43 * (1 - flight) ** 2));
    const y = cover ? height * .57 : height * .43 - size * (65 * (1 - flight) + Math.sin(t * 13) * 6 * (1 - flight));
    const flap = Math.cos(pose * 12 - 1.2);

    grid.save();
    grid.scale(1 / cell, 1 / (cell * 1.45));
    if (!cover && flight > .63) {
      const opacity = Math.min(1, (flight - .63) * 5);
      grid.globalAlpha = opacity;
      grid.save();
      grid.translate(width * .5, height * .43 + size * 42);
      grid.scale(size, size);
      stroke(-144, 13, -45, 2, 91, 5);
      stroke(-45, 2, 90, -2, 104, 5);
      stroke(90, -2, 137, -18, 88, 3);
      stroke(66, -2, 99, 14, 62, 3);
      stroke(-65, 4, -96, -10, 70, 3);
      grid.restore();
      grid.globalAlpha = 1;
    }
    grid.translate(x, y);
    grid.scale(size, size);
    if (perchedNow) {
      grid.translate(0, 11);
      paint(perched, 155);
      paint(mantle, 92);
      stroke(4, 17, 5, 32, 131);
      stroke(5, 31, 15, 30, 131);
      stroke(16, 18, 19, 29, 111);
      stroke(19, 29, 26, 29, 111);
      stroke(33, -45, 36, -45, 255, 4);
    } else {
      grid.scale(cover ? 1 : -1, 1);
      grid.save();
      grid.rotate((cover ? -.19 : -.14 + .34 * flap) + landing * .28);
      grid.scale(1, .76 + .31 * flap);
      paint(farWing, 93);
      grid.restore();
      paint(tail, 113);
      grid.save();
      grid.rotate(cover ? .19 : .38 * flap + landing * .7);
      grid.scale(1, Math.max(.30, 1.06 - .43 * flap));
      paint(wing, 133);
      stroke(-173, -83, -71, -40, 172, 2.8);
      stroke(-134, -45, -55, -22, 170, 2.8);
      stroke(-110, -27, -37, -12, 156, 2.6);
      grid.restore();
      paint(flying, 164);
      stroke(-40, 9, -9, 1, 207, 2.8);
      stroke(19, -15, 43, -24, 203, 3.2);
      stroke(47, -21, 50, -21, 255, 4);
    }
    grid.restore();
  }

  function render(time) {
    grid.clearRect(0, 0, mask.width, mask.height);
    context.clearRect(0, 0, width, height);
    birdAt(time);
    const { data } = grid.getImageData(0, 0, mask.width, mask.height);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `700 ${Math.round(cell * 1.49)}px ui-monospace, Menlo, Consolas, monospace`;
    for (let row = 0; row < mask.height; row++) {
      for (let column = 0; column < mask.width; column++) {
        const pixel = (row * mask.width + column) * 4;
        const alpha = data[pixel + 3] / 255;
        if (alpha < .2) continue;
        const grain = ((column * 37 + row * 17 + (column * row) % 13) % 19) / 19;
        const value = Math.min(1, (data[pixel] / 223) * (.7 + grain * .42)) * alpha;
        const glyph = glyphs[Math.floor(value * (glyphs.length - 1))];
        context.fillStyle = data[pixel] >= 248 ? '#ff3729' : palette[Math.floor(value * (palette.length - 1))];
        context.fillText(glyph, (column + .5) * cell, (row + .5) * cell * 1.45);
      }
    }
  }

  let time = 0;
  function resize() {
    const bounds = canvas.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    cell = Math.max(3, Math.min(width / 93, height / 69));
    mask.width = Math.ceil(width / cell);
    mask.height = Math.ceil(height / (cell * 1.45));
    render(time);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  if (cover) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const start = performance.now();
  let last = -Infinity;
  function animate(now) {
    if (!canvas.isConnected || motion.matches) return;
    if (now - last >= 1000 / 24) {
      time = Math.min((now - start) / 1000, 1.9);
      if (width && height) render(time);
      last = now;
    }
    if (time < 1.9) requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
  addEventListener('raven:ready', () => observer.disconnect(), { once: true });
})();
