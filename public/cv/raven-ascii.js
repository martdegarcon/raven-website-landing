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
  const returnStart = flightEnd - 67;
  const touchdown = returnStart + 1470;
  const landingEnd = touchdown + 960;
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
    fullFlight ? load('/cv/raven-reference-motion.png').catch(() => null) : null,
    load('/cv/raven-wing-pair.png').catch(() => null),
  ]).then(([bird, branch, rig, wing]) => {
    const perched = sample(bird, 0, 67, 58, .23);
    const perch = sample(branch, 0, 88, 14, .13);
    const nearWing = wing && sample(wing, 0, 88, 71, .22);
    const farWing = wing && sample(wing, 88, 88, 71, .17);
    const frames = rig?.getImageData(0, 0, rig.canvas.width, rig.canvas.height);
    let cinematic = Boolean(frames && root.classList.contains('cv-intro') && !motion.matches);
    let onScreen = true;
    let frame = 0;
    let start;
    let idleStart;
    let lastFrame = -Infinity;

    function nearWingPose(open, fold) {
      const sweep = mix(mix(.48,-.08,open),1.1,fold);
      const cos = Math.cos(sweep), sin = Math.sin(sweep);
      const span = mix(.63,.89,open);
      const depth = mix(.64,.84,open);
      return (x,y) => {
        const wingX = x-35, wingY = y-31;
        const along = .866*wingX - .5*wingY;
        const across = .5*wingX + .866*wingY;
        const foldedX = .866*along*.46 + .5*across*.23;
        const foldedY = -.5*along*.46 + .866*across*.23;
        const dx = mix(wingX*span,foldedX,fold);
        const dy = mix(wingY*depth,foldedY,fold);
        return [dx*cos - dy*sin,dx*sin + dy*cos];
      };
    }

    const restingWingPose = nearWingPose(1, 1);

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
      if (nearWing) {
        plot(context, nearWing, (x,y) => {
          const [dx,dy] = restingWingPose(x,y);
          return pose(30+dx,18+dy);
        },foldedWingOpacity,cell*1.55);
      }
      const [eyeX,eyeY] = pose(13.1,3.1);
      context.globalAlpha = blink ? .55 : .78;
      context.fillStyle = blink ? palette[0] : '#a3a9b5';
      context.fillText(blink ? '–' : '·',eyeX,eyeY);
      context.globalAlpha = 1;
    }

    function drawLanding(context, bounds, goal, cell, line, now) {
      const approach = clamp((now - returnStart) / (touchdown - returnStart));
      const ground = clamp((now - touchdown) / (landingEnd - touchdown));
      const arrival = 1 - (1 - approach) ** 1.85;
      const flare = ease((approach - .45) / .55);
      const reach = ease((approach - .58) / .35);
      const weight = Math.sin(Math.PI * clamp(ground / .4)) ** 2;
      const pitch = mix(-.67, 0, flare) + .037 * weight;
      const scale = mix(.70, 1, ease(approach));
      const originX = mix(bounds.width + 28 * cell, goal.left + 42 * cell, arrival);
      const targetY = goal.top + 31 * line;
      const originY = targetY + (-17*(1-ease((approach-.19)/.81)) + 1.5*weight)*line;
      const cos = Math.cos(pitch), sin = Math.sin(pitch);

      drawBranch(context, goal.left, goal.top, cell, line, ease((now - returnStart) / 420));

      function place(x,y) {
        return [
          originX + (x*cos - y*sin)*cell*scale,
          originY + (x*sin + y*cos)*line*scale,
        ];
      }

      function birdPose(x,y) {
        const feet = x < 39 ? ease((y-39)/13) : 0;
        const tucked = feet * (1-reach);
        const head = 1-ease((y-7)/15);
        const px = x-31;
        const py = y-27;
        // Stabilize the head as the chest rotates up. Retract both feet under
        // the body during the glide and plant them before the wings settle.
        const neckAngle = -.76*pitch*head;
        const neckX = x-17, neckY = y-12;
        const correctionX = neckX*Math.cos(neckAngle)-neckY*Math.sin(neckAngle)-neckX;
        const correctionY = neckX*Math.sin(neckAngle)+neckY*Math.cos(neckAngle)-neckY;
        const [xScreen,yScreen] = place(px+10*tucked+correctionX,py-16*tucked+correctionY);
        const planted = now >= touchdown ? feet : 0;
        return [
          mix(xScreen,goal.left+(11+x)*cell,planted),
          mix(yScreen,goal.top+(4+y)*line,planted),
        ];
      }

      const open = ease((approach - .32) / .55);
      const farFold = ease((ground - .03) / .77);
      const nearFold = ease((ground - .10) / .82);

      // Tuck the far wing behind the chest just ahead of the near wing.
      const farSweep = mix(.24,-.15,open) - .84*farFold;
      const farCos = Math.cos(farSweep), farSin = Math.sin(farSweep);
      const farOpacity = mix(.68,.20,farFold) * (1 - ease((farFold - .74) / .26));
      if (farWing && farOpacity > 0) {
        plot(context, farWing, (x,y) => {
          const dx = (x-34) * mix(mix(.58,.74,open),.15,farFold);
          const dy = (y-26) * mix(mix(.58,1.06,open),.24,farFold);
          return place(-4 + dx*farCos - dy*farSin,-10 + 4*farFold + dx*farSin + dy*farCos);
        },farOpacity,cell*scale*1.55);
      }

      plot(context, perched, birdPose, 1, cell*scale*1.55);
      if (nearWing) {
        const wingPose = nearWingPose(open, nearFold);
        // Compensate for the denser glyphs as the feathers gather against the body.
        const opacity = mix(.89,foldedWingOpacity,nearFold);
        plot(context, nearWing, (x,y) => {
          const [dx,dy] = wingPose(x,y);
          return place(-1+dx,-9+dy);
        },opacity,cell*scale*1.55);
      }

      const [eyeX, eyeY] = birdPose(13.1,3.1);
      context.globalAlpha = .78;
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

      if (t >= returnStart) drawLanding(context, bounds, goal, cell, line, t);
      if (t >= flightEnd) return;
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
          // Keep the original foreground pass in front of the returning bird.
          if (t >= returnStart) context.clearRect(px, py, step + 1, step + 1);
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
