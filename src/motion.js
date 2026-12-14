const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Small CSS 3D interactions, rendered only while values are changing. */
function startMotion() {
  const root = document.documentElement;
  const hero = document.querySelector('.hero-grid');
  const art = document.querySelector('.hero-art');
  const openSourceArt = document.querySelector('.opensource-art');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 900px)');
  const mobile = window.matchMedia('(max-width: 700px)');
  const controller = new AbortController();
  const { signal } = controller;
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const scroll = { value: 0, target: 0 };
  const scenes = [...document.querySelectorAll('[data-parallax]')].map((element) => ({
    element,
    anchor: element.closest('[data-parallax-anchor]'),
    distance: Number(element.dataset.parallax),
    value: 0,
    target: 0,
  }));
  let frame = 0;
  let lastTime = 0;
  let needsMeasure = true;
  let heroBounds = null;
  let activeCard = null;
  let heroVisible = true;

  root.classList.add('motion-enabled');

  function requestFrame() {
    if (!frame && !document.hidden) frame = window.requestAnimationFrame(render);
  }

  function measure() {
    needsMeasure = false;
    const strength = mobile.matches ? 0.35 : 1;
    scroll.target = -clamp(window.scrollY, 0, 850) * 0.075 * strength;
    scenes.forEach((scene) => {
      const rect = scene.anchor.getBoundingClientRect();
      const progress = clamp((window.innerHeight / 2 - rect.top - rect.height / 2) / window.innerHeight, -1, 1);
      scene.target = progress * scene.distance * strength;
    });
  }

  function resetPointer() {
    pointer.targetX = 0;
    pointer.targetY = 0;
    requestFrame();
  }

  function resetCard() {
    if (!activeCard) return;
    activeCard.element.classList.remove('tilt-active');
    ['--tilt-x', '--tilt-y', '--pointer-x', '--pointer-y', '--shine-x', '--shine-y'].forEach((name) => {
      activeCard.element.style.removeProperty(name);
    });
    activeCard = null;
  }

  function render(time) {
    frame = 0;
    if (document.hidden) return;
    if (needsMeasure) measure();
    const delta = lastTime ? Math.min(time - lastTime, 48) : 16;
    lastTime = time;
    const smoothing = 1 - Math.exp(-delta / 85);
    let moving = false;
    function ease(state, key, targetKey) {
      const difference = state[targetKey] - state[key];
      if (Math.abs(difference) < 0.002) state[key] = state[targetKey];
      else {
        state[key] += difference * smoothing;
        moving = true;
      }
    }

    ease(pointer, 'x', 'targetX');
    ease(pointer, 'y', 'targetY');
    ease(scroll, 'value', 'target');
    if (heroVisible) {
      art.style.setProperty('--scene-rx', `${(-pointer.y * 6).toFixed(3)}deg`);
      art.style.setProperty('--scene-ry', `${(pointer.x * 9).toFixed(3)}deg`);
      art.style.setProperty('--scene-scroll', `${scroll.value.toFixed(3)}px`);
      art.style.setProperty('--glow-x', `${50 + pointer.x * 18}%`);
      art.style.setProperty('--glow-y', `${45 + pointer.y * 15}%`);
    }

    scenes.forEach((scene) => {
      ease(scene, 'value', 'target');
      scene.element.style.setProperty('--parallax-y', `${scene.value.toFixed(3)}px`);
    });

    if (activeCard) {
      ease(activeCard, 'x', 'targetX');
      ease(activeCard, 'y', 'targetY');
      const { element, x, y } = activeCard;
      element.style.setProperty('--tilt-x', `${(-y * 3.2).toFixed(3)}deg`);
      element.style.setProperty('--tilt-y', `${(x * 4.5).toFixed(3)}deg`);
      element.style.setProperty('--pointer-x', x.toFixed(4));
      element.style.setProperty('--pointer-y', y.toFixed(4));
      element.style.setProperty('--shine-x', `${50 + x * 45}%`);
      element.style.setProperty('--shine-y', `${50 + y * 45}%`);
    }
    if (moving) requestFrame();
    else lastTime = 0;
  }

  hero.addEventListener('pointerenter', () => {
    heroBounds = hero.getBoundingClientRect();
  }, { signal });
  hero.addEventListener('pointermove', (event) => {
    if (!finePointer.matches || event.pointerType === 'touch') return;
    heroBounds ??= hero.getBoundingClientRect();
    pointer.targetX = clamp(((event.clientX - heroBounds.left) / heroBounds.width - 0.5) * 2, -1, 1);
    pointer.targetY = clamp(((event.clientY - heroBounds.top) / heroBounds.height - 0.5) * 2, -1, 1);
    requestFrame();
  }, { signal, passive: true });
  hero.addEventListener('pointerleave', resetPointer, { signal });

  document.querySelectorAll('.product-card').forEach((element) => {
    element.addEventListener('pointerenter', (event) => {
      if (!finePointer.matches || event.pointerType === 'touch') return;
      resetCard();
      const bounds = element.getBoundingClientRect();
      activeCard = { element, bounds, x: 0, y: 0, targetX: 0, targetY: 0 };
      element.classList.add('tilt-active');
    }, { signal });
    element.addEventListener('pointermove', (event) => {
      if (activeCard?.element !== element || !finePointer.matches) return;
      const { bounds } = activeCard;
      activeCard.targetX = clamp(((event.clientX - bounds.left) / bounds.width - 0.5) * 2, -1, 1);
      activeCard.targetY = clamp(((event.clientY - bounds.top) / bounds.height - 0.5) * 2, -1, 1);
      requestFrame();
    }, { signal, passive: true });
    element.addEventListener('pointerleave', () => {
      if (activeCard?.element === element) resetCard();
    }, { signal });
  });

  window.addEventListener('scroll', () => {
    needsMeasure = true;
    heroBounds = null;
    resetCard();
    requestFrame();
  }, { signal, passive: true });
  window.addEventListener('resize', () => {
    needsMeasure = true;
    heroBounds = null;
    resetPointer();
    resetCard();
    requestFrame();
  }, { signal, passive: true });
  document.addEventListener('click', resetCard, { signal });
  finePointer.addEventListener('change', () => {
    resetPointer();
    resetCard();
  }, { signal });
  document.addEventListener('visibilitychange', () => {
    root.classList.toggle('motion-paused', document.hidden);
    if (document.hidden) {
      window.cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
      resetPointer();
      resetCard();
    } else {
      needsMeasure = true;
      requestFrame();
    }
  }, { signal });

  const observer = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.target === hero) {
        heroVisible = entry.isIntersecting;
        art.classList.toggle('is-offscreen', !heroVisible);
        if (heroVisible) requestFrame();
      } else {
        entry.target.classList.toggle('is-offscreen', !entry.isIntersecting);
      }
    });
  }, { rootMargin: '80px' }) : null;
  observer?.observe(hero);
  if (openSourceArt) observer?.observe(openSourceArt);
  requestFrame();

  return () => {
    controller.abort();
    observer?.disconnect();
    window.cancelAnimationFrame(frame);
    resetCard();
    root.classList.remove('motion-enabled', 'motion-paused');
    art.classList.remove('is-offscreen');
    openSourceArt?.classList.remove('is-offscreen');
    ['--scene-rx', '--scene-ry', '--scene-scroll', '--glow-x', '--glow-y'].forEach((name) => art.style.removeProperty(name));
    scenes.forEach(({ element }) => element.style.removeProperty('--parallax-y'));
  };
}

export function initMotion() {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const noop = () => undefined;
  let stop = noop;
  function updatePreference() {
    stop();
    stop = preference.matches ? noop : startMotion();
  }
  preference.addEventListener('change', updatePreference);
  updatePreference();
}
