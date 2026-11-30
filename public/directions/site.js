const language = document.documentElement.lang;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const locationUrl = new URL(location.href);
const preview = /\.vercel\.app$/.test(location.hostname) ||
  ['localhost', '127.0.0.1'].includes(location.hostname);

const languageLinks = document.querySelectorAll('.lang-switch');
function updateLanguageLinks() {
  const url = new URL(location.href);
  url.searchParams.set('lang', language === 'en' ? 'ru' : 'en');
  for (const link of languageLinks) link.href = url.href;
}
updateLanguageLinks();
addEventListener('hashchange', updateLanguageLinks);

for (const link of document.querySelectorAll('[data-localize]')) {
  let url = new URL(link.href);
  if (preview && url.origin === 'https://raven-custom.com' && url.pathname === '/') {
    url = new URL('/portal/', locationUrl);
  }
  url.searchParams.set('lang', language);
  link.href = url.href;
}

document.getElementById('year').textContent = new Date().getFullYear();
if (language === 'ru') {
  for (const image of document.querySelectorAll('[data-ru-src]')) image.src = image.dataset.ruSrc;
}

const fixedMenu = document.getElementById('menu');
const splitHero = document.querySelector('.pyro-hero');

function syncFixedMenu() {
  if (splitHero) {
    fixedMenu.classList.toggle('show', splitHero.getBoundingClientRect().bottom < 112 ||
      fixedMenu.classList.contains('open'));
  }
}

for (const toggle of document.querySelectorAll('[data-menu-toggle]')) {
  const panel = document.getElementById(toggle.getAttribute('aria-controls'));
  const collapsible = panel.classList.contains('ai-menu');
  const root = collapsible ? panel : fixedMenu;
  const hitArea = collapsible ? toggle : toggle.closest('.menu-header');

  function setMenu(open) {
    if (open && collapsible) {
      const button = toggle.getBoundingClientRect();
      const bounds = panel.getBoundingClientRect();
      panel.style.setProperty('--ox', `${button.left + button.width / 2 - bounds.left}px`);
      panel.style.setProperty('--oy', `${button.top + button.height / 2 - bounds.top}px`);
    }
    root.classList.toggle('open', open);
    toggle.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', language === 'ru'
      ? (open ? 'Закрыть меню' : 'Открыть меню')
      : (open ? 'Close menu' : 'Open menu'));
    panel.inert = !open;
    syncFixedMenu();
  }

  setMenu(false);
  hitArea.addEventListener('click', () => setMenu(!root.classList.contains('open')));
  panel.addEventListener('click', event => {
    if (event.target.closest('a[href^="#"]')) setMenu(false);
  });
  document.addEventListener('click', event => {
    if (!hitArea.contains(event.target) && !panel.contains(event.target)) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !root.classList.contains('open')) return;
    setMenu(false);
    toggle.focus();
  });
}

addEventListener('scroll', syncFixedMenu, { passive: true });
addEventListener('resize', syncFixedMenu);
const clocks = document.querySelectorAll('[data-clock]');
function tickClock() {
  const time = new Date().toLocaleTimeString(language === 'ru' ? 'ru-RU' : 'en-GB', { hour12: false });
  for (const clock of clocks) clock.textContent = `${time} LOCAL`;
}
tickClock();
setInterval(tickClock, 1000);

function startPage() {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('in');
      reveal.unobserve(entry.target);
    }
  }, { threshold: 0.06 });

  for (const item of document.querySelectorAll('.reveal')) reveal.observe(item);

  const flame = document.querySelector('.pyro-stage video');
  if (flame && !reducedMotion.matches) {
    reducedMotion.addEventListener('change', event => {
      if (event.matches) flame.pause();
    });
    const watch = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      watch.disconnect();
      if (reducedMotion.matches) return;
      flame.src = '/pyrotech/fire.mp4';
      flame.play().catch(() => {});
    }, { threshold: .25 });
    watch.observe(flame);
  }
}

function startIntro() {
  const loader = document.getElementById('loader');
  const root = document.documentElement;
  if (!root.classList.contains('loading')) {
    loader.remove();
    startPage();
    return;
  }

  const skip = loader.querySelector('.loader-skip');
  const count = document.getElementById('loaderCount');
  const title = document.querySelector('main h1');
  const raven = loader.classList.contains('k-cv');
  const flame = loader.querySelector('.loader-pyro-video');
  const first = performance.now();
  let ending = false;
  let focusTitle = false;
  let stageTimer;

  function finish(immediate = false) {
    if (ending) return;
    ending = true;
    clearTimeout(stageTimer);
    if (flame) flame.pause();

    const release = () => {
      loader.classList.add('gone');
      root.classList.remove('loading');
      startPage();
      if (focusTitle) title.focus({ preventScroll: true });
    };

    if (immediate) {
      loader.remove();
      release();
      return;
    }

    loader.classList.add('out');
    setTimeout(release, 470);
    setTimeout(() => loader.remove(), 1050);
  }

  skip.addEventListener('click', () => {
    focusTitle = true;
    finish(true);
  });
  reducedMotion.addEventListener('change', event => {
    if (event.matches) finish(true);
  }, { once: true });

  function updateCount(now) {
    if (ending) return;
    const progress = Math.min(1, Math.max(0, (now - first) / (raven ? 2850 : 1480)));
    count.textContent = String(Math.round(progress * 100)).padStart(3, '0');
    if (progress < 1) requestAnimationFrame(updateCount);
  }
  loader.classList.add('go', 'f');
  requestAnimationFrame(updateCount);

  if (raven) {
    const images = [...loader.querySelectorAll('.raven-scene img')];
    const artwork = Promise.all(images.map(image => image.decode())).then(() => true, () => false);
    let timeout;
    const fallback = new Promise(resolve => { timeout = setTimeout(() => resolve(false), 1100); });
    Promise.race([artwork, fallback]).then(ready => {
      clearTimeout(timeout);
      if (ending) return;
      loader.classList.add(ready ? 'raven-ready' : 'raven-fallback');
      stageTimer = setTimeout(finish, ready ? 2930 : 880);
    });
  } else {
    flame.src = '/pyrotech/fire.mp4';
    flame.play().catch(() => {});
    stageTimer = setTimeout(finish, 1520);
  }
}
startIntro();

const atlasButton = document.querySelector('[data-atlas-open]');
if (atlasButton) {
  atlasButton.hidden = false;
  atlasButton.addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.title = 'Raven Custom Atlas';
    frame.src = `https://raven-custom-atlas.com/?lang=${language}`;
    document.querySelector('.atlas-preview').replaceWith(frame);
    atlasButton.hidden = true;
    frame.focus({ preventScroll: true });
  });
}
