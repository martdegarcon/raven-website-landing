(() => {
  const target = document.querySelector('[data-raven-idle]');
  const scene = document.querySelector('.cv-cinematic canvas');
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const glyphs = '.:+*=#%@';
  const palette = ['#333741', '#515661', '#737986', '#9299a7', '#afb6c3', '#d5dbe6'];
  const grid = { width: 92, height: 70 };
  const touchdown = 4930;
  const landingEnd = touchdown + 390;
  const revealTime = 700;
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

  function plot(context, points, pose, opacity, font) {
    if (opacity <= 0) return;
    context.globalAlpha = opacity;
    context.font = `600 ${Math.max(2, font)}px ui-monospace, Menlo, Consolas, monospace`;
    for (const point of points) {
      const [x, y] = pose(point.x, point.y);
      context.fillStyle = point.color;
      context.fillText(point.glyph, x, y);
    }
    context.globalAlpha = 1;
  }

  Promise.all([
    load('/cv/raven-idle.png'),
    load('/cv/raven-branch.png'),
    fullFlight ? load('/cv/raven-landing-wing.png').catch(() => null) : null,
  ]).then(([bird, branch, wing]) => {
    const perched = sample(bird, 0, 67, 58, .23);
    const perch = sample(branch, 0, 88, 14, .13);
    const wingPoints = wing && sample(wing, 0, 67, 67, .23);
    let cinematic = Boolean(wingPoints && root.classList.contains('cv-intro') && !motion.matches);
    let onScreen = true;
    let frame = 0;
    let start;
    let idleStart;
    let lastFrame = -Infinity;

    function drawBranch(context, left, top, cell, line, opacity = 1) {
      plot(context, perch, (x,y) => [left+(2+x)*cell,top+(54+y)*line], .83 * opacity, cell*1.55);
    }

    function drawPerch(context, left, top, cell, line, t) {
      drawBranch(context, left, top, cell, line);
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
      plot(context, perched, pose, 1, cell*1.55);
      const [eyeX,eyeY] = pose(13.1,3.1);
      context.globalAlpha = blink ? .55 : .78;
      context.fillStyle = blink ? palette[0] : '#a3a9b5';
      context.fillText(blink ? '–' : '·',eyeX,eyeY);
      context.globalAlpha = 1;
    }

    function drawFlight(context, bounds, goal, cell, line, now) {
      const progress = clamp(now / touchdown);
      const fold = ease((now - touchdown) / (landingEnd - touchdown));
      const crouch = Math.sin(fold * Math.PI) * 1.45;
      const endX = goal.left + 42 * cell;
      const endY = goal.top + 31 * line;
      const W = bounds.width;
      const H = bounds.height;
      // The opening points trace the distant right-to-left pass in IMG_8224.
      // Continue that pass in one bank so the same body can reach the perch.
      const path = [
        [.88*W,.22*H], [.76*W,.21*H], [.49*W,.23*H], [.24*W,.34*H],
        [.30*W,.48*H], [.61*W,.46*H], [.81*W,.34*H],
        [mix(endX,.79*W,.34),mix(endY,.30*H,.36)], [endX,endY],
      ];
      const along = progress * (path.length - 1);
      const segment = Math.min(path.length - 2, Math.floor(along));
      const t = along - segment;
      const a = path[Math.max(0,segment - 1)];
      const b = path[segment];
      const c = path[segment + 1];
      const d = path[Math.min(path.length - 1,segment + 2)];
      function coordinate(axis) {
        const incoming = (c[axis] - a[axis]) * .5;
        const outgoing = segment === path.length - 2 ? 0 : (d[axis] - b[axis]) * .5;
        return (2*t**3-3*t*t+1)*b[axis] + (t**3-2*t*t+t)*incoming +
          (3*t*t-2*t**3)*c[axis] + (t**3-t*t)*outgoing;
      }
      let originX = coordinate(0);
      let originY = coordinate(1);

      const leftBank = ease((progress-.34)/.20);
      const rightBank = ease((progress-.71)/.18);
      const yaw = Math.PI*(leftBank - rightBank);
      const horizontal = Math.cos(yaw);
      const depth = Math.sin(yaw);
      const size = mix(.21,.91,ease(progress/.7)) + .09*ease((progress-.81)/.19);
      const pitch = (-.32 + .20 * Math.sin(progress*2*Math.PI)) * (1-ease((progress-.69)/.31));
      const cos = Math.cos(pitch), sin = Math.sin(pitch);
      const feet = ease((progress-.79)/.17);
      const lift = (Math.cos(progress*Math.PI*13) * (1 - ease((progress-.81)/.16)));
      const opacity = ease(progress/.054);

      drawBranch(context, goal.left, goal.top, cell, line, ease((progress - .71) / .19));

      function place(x, y, z) {
        const facing = x * horizontal + (y*.12 + z)*depth;
        return [
          originX + (facing*cos - y*sin)*cell*size,
          originY + (facing*sin + y*cos)*line*size,
        ];
      }
      function body(x,y) {
        const leg = x < 39 ? ease((y - 40) / 12) : 0;
        const tuck = leg * (1-feet);
        const thickness = 13*(Math.abs(x-30)/32)**1.45;
        return place(x - 31 - tuck*5, y - 27 - tuck*10 + crouch*(1-leg), thickness);
      }
      function wingPose(far) {
        const span = (far ? .58 : .88) * (1-fold);
        const sweep = (far ? .34 : -.26) + lift * (far ? -.29 : .48);
        const wc = Math.cos(sweep), ws = Math.sin(sweep);
        const beat = (far ? .69 : .60) + lift * (far ? .61 : .88);
        return (x,y) => {
          const dx = (x-29)*span;
          const dy = (y-42)*span*beat;
          const reach = (far ? -1 : 1) * dx * .88;
          return place(4 + dx*wc - dy*ws, -6 + dx*ws + dy*wc, reach);
        };
      }

      const far = wingPose(true);
      const near = wingPose(false);
      if (progress < .99) {
        const box = [[0,0],[0,58],[67,0],[67,58]].map(([x,y])=>body(x,y));
        const corners = [[16,0],[16,55],[60,0],[60,55]];
        for (const [x,y] of corners) box.push(far(x,y),near(x,y));
        const xs = box.map(point=>point[0]), ys = box.map(point=>point[1]);
        const pad = cell * size;
        originX += Math.max(0,pad-Math.min(...xs)) - Math.max(0,Math.max(...xs)-W+pad);
        originY += Math.max(0,pad-Math.min(...ys)) - Math.max(0,Math.max(...ys)-H+pad);
      }

      const font = cell*size*1.55;
      const wings = opacity*Math.min(1,2*(1-fold));
      plot(context, wingPoints, far, wings*.48, font);
      plot(context, perched, body, opacity, font);
      plot(context, wingPoints, near, wings*.88, font);
      const [eyeX, eyeY] = body(13.1,3.1);
      context.globalAlpha = .78*opacity;
      context.fillStyle = '#a3a9b5';
      context.fillText('·',eyeX,eyeY);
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
      if (t >= landingEnd) {
        root.classList.add('cv-releasing');
        drawPerch(context, goal.left, goal.top, cell, line, 0);
        if (t < landingEnd + revealTime) return;
        cinematic = false;
        idleStart = now;
        release();
        update(now);
        return;
      }

      drawFlight(context, bounds, goal, cell, line, t);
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
