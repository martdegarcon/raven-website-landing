const lang = document.documentElement.lang;
const url = new URL(location.href);

for (const link of document.querySelectorAll('[data-lang]')) {
  url.searchParams.set('lang', link.dataset.lang);
  link.href = url.href;
  if (lang === link.dataset.lang) link.setAttribute('aria-current', 'true');
}

for (const link of document.querySelectorAll('[data-localize]')) {
  const destination = new URL(link.href);
  destination.searchParams.set('lang', lang);
  link.href = destination.href;
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const intro = document.querySelector('.cv-hero');
const skip = document.querySelector('.intro-skip');

if (intro && skip && !reducedMotion.matches && !location.hash) {
  const finish = () => {
    intro.classList.remove('is-intro');
    skip.hidden = true;
  };

  skip.addEventListener('click', () => {
    finish();
    intro.querySelector('h1').focus({ preventScroll: true });
  });

  const birds = [...intro.querySelectorAll('.raven-bird img')];
  const ready = Promise.all(birds.map(img => img.decode()));
  let deadline;
  const loadWindow = new Promise(resolve => { deadline = setTimeout(() => resolve(false), 650); });

  Promise.race([ready.then(() => true).catch(() => false), loadWindow]).then(loaded => {
    clearTimeout(deadline);
    document.documentElement.classList.remove('intro-pending');
    if (!loaded || reducedMotion.matches || scrollY > 80) return;
    intro.classList.add('is-intro');
    skip.hidden = false;
    setTimeout(finish, 2900);
  });
}

const atlasButton = document.querySelector('[data-atlas-open]');
if (atlasButton) {
  atlasButton.hidden = false;
  atlasButton.addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.title = 'Raven Custom Atlas';
    frame.src = `https://raven-custom-atlas.com/?lang=${lang}`;
    const preview = document.querySelector('.atlas-preview');
    preview.replaceWith(frame);
    atlasButton.hidden = true;
    frame.focus({ preventScroll: true });
  });
}

if (lang === 'ru') {
  for (const img of document.querySelectorAll('[data-ru-src]')) img.src = img.dataset.ruSrc;
}

const fire = document.querySelector('[data-motion-src]');
if (fire && !reducedMotion.matches) {
  fire.addEventListener('playing', () => fire.classList.add('playing'), { once: true });
  fire.src = fire.dataset.motionSrc;
  fire.play().catch(() => {});
  reducedMotion.addEventListener('change', event => {
    if (event.matches) fire.pause();
  });
}
