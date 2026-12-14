import { initMotion } from './motion.js';

window.aiaoI18n?.apply();
const translate = (key, fallback) => window.aiaoI18n?.t(key) ?? fallback;

const root = document.documentElement;
root.classList.add('js');

const menuToggle = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#site-nav');
const mobileMedia = window.matchMedia('(max-width: 700px)');

function closeMenu({ restoreFocus = false } = {}) {
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-label', translate('menu.open', '打开导航菜单'));
  navigation.classList.remove('is-open');
  if (restoreFocus) menuToggle.focus();
}

menuToggle.addEventListener('click', () => {
  const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
  menuToggle.setAttribute('aria-expanded', String(!isOpen));
  menuToggle.setAttribute('aria-label', isOpen ? translate('menu.open', '打开导航菜单') : translate('menu.close', '关闭导航菜单'));
  navigation.classList.toggle('is-open', !isOpen);
});

navigation.addEventListener('click', (event) => {
  if (event.target.closest('a')) closeMenu();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
    closeMenu({ restoreFocus: true });
  }
});

document.addEventListener('click', (event) => {
  if (!event.target.closest('.header-inner')) closeMenu();
});

mobileMedia.addEventListener('change', () => closeMenu());

const header = document.querySelector('.site-header');
const headerBrand = document.querySelector('.header-brand');
const heroArt = document.querySelector('.hero-art');
const hero = document.querySelector('.hero');

if ('IntersectionObserver' in window) {
  let brandObserver;

  function updateHeaderBrand() {
    // The sticky header covers the top of the viewport; wait until the hero art passes it.
    const visible = heroArt.getBoundingClientRect().bottom <= header.getBoundingClientRect().bottom;
    headerBrand.classList.toggle('is-visible', visible);
  }

  function observeHeroBrand() {
    brandObserver?.disconnect();
    const headerHeight = header.getBoundingClientRect().height;
    // Observe the full hero so large scroll jumps also work on short mobile screens.
    const bottomSpace = hero.getBoundingClientRect().bottom - heroArt.getBoundingClientRect().bottom;
    brandObserver = new IntersectionObserver(updateHeaderBrand, {
      rootMargin: `-${headerHeight + bottomSpace}px 0px 0px 0px`,
      threshold: 0,
    });
    brandObserver.observe(hero);
    updateHeaderBrand();
  }

  observeHeroBrand();
  window.addEventListener('resize', observeHeroBrand, { passive: true });
  window.addEventListener('pageshow', updateHeaderBrand);
} else {
  headerBrand.classList.add('is-visible');
}

if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08 });
  document.querySelectorAll('.reveal').forEach((element) => {
    element.classList.add('will-reveal');
    revealObserver.observe(element);
  });
}

document.querySelector('#year').textContent = new Intl.DateTimeFormat('en', {
  year: 'numeric',
  timeZone: 'Asia/Shanghai',
}).format(new Date());

initMotion();
