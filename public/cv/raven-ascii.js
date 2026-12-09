(() => {
  const target = document.querySelector('[data-raven-idle]');
  const scene = document.querySelector('.cv-cinematic canvas');
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const glyphs = '.:+*=#%@';
  const palette = ['#333741', '#515661', '#737986', '#9299a7', '#afb6c3', '#d5dbe6'];
  const grid = { width: 92, height: 70, x: 39, y: 30 };
  const flightEnd = 3970;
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

  function extent(points) {
    const xs = points.map(point => point.x);
    const ys = points.map(point => point.y);
    const left = Math.min(...xs), right = Math.max(...xs);
    const top = Math.min(...ys), bottom = Math.max(...ys);
    return [[left,top],[left,bottom],[right,top],[right,bottom]];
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
    fullFlight ? load('/cv/raven-flight-rig.png').catch(() => null) : null,
  ]).then(([bird, branch, rig]) => {
    const perched = sample(bird, 0, 67, 58, .23);
    const perch = sample(branch, 0, 88, 14, .13);
    const body = rig && sample(rig, 0, 67, 67, .24);
    const wing = rig && sample(rig, 67, 67, 67, .23);
    const limits = rig && { body:extent(body), wing:extent(wing), perched:extent(perched) };
    let cinematic = Boolean(rig && root.classList.contains('cv-intro') && !motion.matches);
    let onScreen = true;
    let frame = 0;
    let start;
    let idleStart;
    let lastFrame = -Infinity;

    function drawPerch(context, left, top, cell, line, t, opacity = 1, showBird = true) {
      plot(context, perch, (x,y) => [left+(2+x)*cell,top+(54+y)*line], .83 * opacity, cell*1.55);
      if (!showBird) return;
      const breath = Math.sin(t*1.9);
      const gaze = Math.max(0, Math.sin(t*.81-.85)) ** 4;
      const nod = Math.max(0, Math.sin(t*.53-1.8)) ** 8;
      plot(context, perched, (x,y) => {
        const head = Math.max(0, 1-y/25) ** 1.45;
        const torso = Math.max(0, 1-y/51);
        return [
          left+(11+x+head*(gaze*3.5-nod*1.35)+torso*breath*.2)*cell,
          top+(4+y+head*(nod*3.3-gaze*1.2)+torso*breath*.46)*line,
        ];
      },opacity,cell*1.55);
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
        root.classList.add('cv-releasing');
        drawPerch(context, goal.left, goal.top, cell, line, 0);
        if (t < flightEnd + revealTime) return;
        cinematic = false;
        idleStart = now;
        release();
        update(now);
        return;
      }

      const progress = clamp(t / flightEnd);
      const landing = ease((progress - .69) / .31);
      const settle = ease((progress - .86) / .14);
      const W = bounds.width, H = bounds.height;
      const size = Math.min(W/125,H/104);
      const glide = ease(progress/.55);
      const bank = ease((progress-.43)/.17);
      const turn = ease((progress-.57)/.22);
      // One bank takes the bird across the frame; the return brings it to its perch.
      let x = mix(W * (.87 - .62*glide + .49*turn), goal.left+grid.x*cell, landing);
      let y = mix(H * (.21 + .25*glide - .12*turn), goal.top+grid.y*line, landing);
      const facing = mix(Math.cos(Math.PI*(bank-turn)),1,landing);
      const scaleX = mix(size*(.22 + .92*glide - .21*turn),cell,landing);
      const scaleY = mix(scaleX,line,landing);
      const tilt = -.22 + .32*Math.sin(progress*Math.PI*2) + .27*bank*(1-turn);
      const angle = tilt * (1-landing);
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const opacity = ease(progress/.08);
      const flap = Math.cos(progress * Math.PI * 11.8) * (1 - ease((progress-.69)/.21));
      const fold = 1-ease((progress-.81)/.18);
      drawPerch(context, goal.left, goal.top, cell, line, 0, ease((progress-.59)/.22), false);

      function place(px,py) {
        const horizontal = px*facing;
        return [x+(horizontal*cos-py*sin)*scaleX,y+(horizontal*sin+py*cos)*scaleY];
      }
      function wingPose(far) {
        const shoulder = far ? .72 : 1;
        const wingAngle = (far ? .30 : -.16) + flap*(far ? -.55 : .75);
        const wc = Math.cos(wingAngle), ws = Math.sin(wingAngle);
        return (px,py) => {
          const dx = (px-27)*shoulder*fold;
          const dy = (py-42)*shoulder*fold*(.46+.75*flap);
          return place(dx*wc-dy*ws+2,dx*ws+dy*wc-1);
        };
      }
      const far = wingPose(true);
      const near = wingPose(false);
      const inFlight = (px,py) => place(px-26,py-46);
      const touchdownPose = (px,py) => place(px-28,py-26);
      const span = limits.body.map(([px,py])=>inFlight(px,py));
      if (fold > .01) span.push(...limits.wing.flatMap(([px,py])=>[far(px,py),near(px,py)]));
      if (settle > 0) span.push(...limits.perched.map(([px,py])=>touchdownPose(px,py)));
      const xs = span.map(point=>point[0]), ys = span.map(point=>point[1]);
      const padding = Math.max(6, scaleX);
      x += Math.max(0,padding-Math.min(...xs)) - Math.max(0,Math.max(...xs)-W+padding);
      y += Math.max(0,padding-Math.min(...ys)) - Math.max(0,Math.max(...ys)-H+padding);

      const wingOpacity = opacity*Math.min(1,fold*3);
      plot(context, wing, far, wingOpacity*.48, scaleX*1.5);
      plot(context, body, inFlight, opacity*(1-settle), scaleX*1.55);
      plot(context, perched, touchdownPose, settle, scaleX*1.55);
      plot(context, wing, near, wingOpacity*.94, scaleX*1.5);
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
