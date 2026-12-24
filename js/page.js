// The menu, the dots, the planet around the photo, the project details,
// and everything that moves with scrolling.
(() => {
  'use strict';

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sections = [...document.querySelectorAll('main > section')];
  const clamp = (value) => Math.max(0, Math.min(1, value));
  // how far a value is on its way from a to b, from 0 to 1
  const part = (value, a, b) => clamp((value - a) / (b - a));
  // writes a CSS variable only when it changed
  const setVariable = (element, name, value) => {
    const text = String(Math.round(value * 1000) / 1000);
    if (element.style.getPropertyValue(name) !== text) element.style.setProperty(name, text);
  };

  // ---------- menu, dots and the planet around the photo ----------

  const links = [...document.querySelectorAll('.menu a, .dots a')];
  const orbits = document.querySelectorAll('.orbit');
  let current = '';

  function showPlace(tops, vh, pageHeight) {
    const room = pageHeight - vh;
    const progress = room > 0 ? clamp(scrollY / room) : 0;
    let index = 0;
    tops.forEach((top, i) => {
      if (top <= vh * 0.4) index = i;
    });
    if (progress > 0.995) index = sections.length - 1;
    for (const orbit of orbits) orbit.style.transform = `rotate(${progress * 360}deg)`;
    if (sections[index].id === current) return;
    current = sections[index].id;
    for (const link of links) {
      if (link.hash === `#${current}`) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  }

  // ---------- phones and tablets: the side menu slides in ----------

  const small = matchMedia('(max-width: 900px), (max-height: 520px)');
  const sideBar = document.getElementById('side-bar');
  const openButton = document.getElementById('menu-open');
  const closeButton = document.getElementById('menu-close');
  const behind = document.querySelectorAll('main, .top-bar, .skip');

  function showMenu(open) {
    document.documentElement.classList.toggle('menu-is-open', open);
    openButton.setAttribute('aria-expanded', String(open));
    for (const element of behind) element.inert = open; // nothing behind the menu can be reached
  }

  function hideMenu() {
    if (!document.documentElement.classList.contains('menu-is-open')) return;
    showMenu(false);
    openButton.focus({ preventScroll: true });
  }

  openButton.addEventListener('click', () => {
    showMenu(true);
    closeButton.focus({ preventScroll: true });
  });
  closeButton.addEventListener('click', hideMenu);
  document.getElementById('shade').addEventListener('click', hideMenu);
  sideBar.addEventListener('click', (event) => event.target.closest('a[href^="#"]') && hideMenu());
  addEventListener('keydown', (event) => event.key === 'Escape' && hideMenu());
  small.addEventListener('change', hideMenu); // for example when a tablet is turned

  // ---------- the lines next to the headings ----------

  const headings = [...document.querySelectorAll('.ruled')].map((element) => ({
    element,
    section: element.closest('section'),
    first: !element.classList.contains('sub'),
  }));

  function headingProgress({ element, section, first }, vh, pageHeight) {
    const top = element.getBoundingClientRect().top;
    // where the heading rests when its section fills the screen
    const resting = first ? top - section.getBoundingClientRect().top + vh * 0.04 : 0;
    // the last headings can't reach the top, so they finish at the end of the page
    const highest = top + scrollY - (pageHeight - vh) + 4;
    const end = Math.max(vh * 0.3, resting, highest);
    const start = Math.max(vh * 0.95, end + vh * 0.3);
    return part(-top, -start, -end);
  }

  // ---------- the Klar scene: a letter lands, a red line scans it, the answer appears ----------

  const HOLD = 0.9; // how long the page holds still, in screens
  const scrub = document.querySelector('.scrub');
  const card = scrub.querySelector('.proj');
  const scene = scrub.querySelector('.scene');
  const captions = [...scrub.querySelectorAll('.step span')];
  const wide = matchMedia('(min-width: 901px) and (min-height: 521px)');
  let rest = 0; // distance from the top of the screen while it holds
  let pinned = false;

  function measureScene() {
    if (calm) return;
    scrub.classList.add('playing');
    const cardHeight = card.offsetHeight;
    pinned = wide.matches && cardHeight < innerHeight - 40;
    scrub.classList.toggle('pinned', pinned);
    if (pinned) {
      rest = Math.round((innerHeight - cardHeight) / 2);
      scrub.style.setProperty('--top', `${rest}px`);
      scrub.style.height = `${Math.round(cardHeight + innerHeight * HOLD)}px`;
    } else {
      scrub.style.height = '';
    }
  }

  // 0 = the letter comes in, 1 = the answer is complete
  function sceneProgress(vh) {
    if (pinned) return part(rest - scrub.getBoundingClientRect().top, -vh * 0.3, vh * HOLD * 0.85);
    return part(-scene.getBoundingClientRect().top, -vh * 0.8, -vh * 0.12);
  }

  function showScene(progress) {
    const scan = part(progress, 0.38, 0.92);
    setVariable(scene, '--in', 1 - (1 - part(progress, 0, 0.34)) ** 3);
    setVariable(scene, '--scan', scan);
    setVariable(scene, '--beam', scan > 0 && scan < 1 ? 1 : 0);
    const now = scan <= 0 ? 0 : scan < 1 ? 1 : 2;
    captions.forEach((caption, i) => caption.classList.toggle('on', i === now));
  }

  // ---------- one update per frame: first measure everything, then change it ----------

  let waiting = false;

  function update() {
    waiting = false;
    const vh = innerHeight;
    const pageHeight = document.documentElement.scrollHeight;
    const tops = sections.map((section) => section.getBoundingClientRect().top);
    const lines = calm ? [] : headings.map((heading) => headingProgress(heading, vh, pageHeight));
    const progress = calm ? 1 : sceneProgress(vh);

    showPlace(tops, vh, pageHeight);
    if (calm) return;
    lines.forEach((value, i) => setVariable(headings[i].element, '--p', value));
    showScene(progress);
  }

  function requestUpdate() {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(update);
  }

  function remeasure() {
    measureScene();
    requestUpdate();
  }

  addEventListener('scroll', requestUpdate, { passive: true });
  addEventListener('resize', remeasure);
  measureScene();
  update();
  document.fonts.ready.then(() => {
    measureScene();
    update();
    // the page may have grown above a linked section, such as #contact
    const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView({ behavior: 'instant' });
  });

  // ---------- "See how it works" opens the details under a project ----------

  for (const button of document.querySelectorAll('.more')) {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    const label = button.querySelector('span');
    const closedLabel = label.textContent;
    const video = panel.querySelector('video');
    const flow = panel.querySelector('.flow');

    button.hidden = false;
    button.addEventListener('click', () => {
      const open = panel.hidden;
      panel.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      label.textContent = open ? 'Hide details' : closedLabel;
      flow.dispatchEvent(new Event(open ? 'opened' : 'closed'));
      if (video && open && !video.poster) video.poster = video.dataset.poster;
      if (video && !open) video.pause();
      requestUpdate();
      if (!open) return;
      // while the Klar scene holds, its details start below the screen: bring them into view
      const top = panel.getBoundingClientRect().top;
      if (top > innerHeight * 0.6) {
        scrollTo({ top: scrollY + top - innerHeight * 0.3, behavior: calm ? 'instant' : 'smooth' });
      }
    });
  }

  // ---------- computer with a mouse wheel: slide from section to section ----------
  // When the edge of a section is in view, one more turn slides to the next one.
  // Long sections scroll normally until their end. Keys, the scroll bar and touch are left alone.

  const slides = matchMedia('(min-width: 1100px) and (min-height: 620px) and (pointer: fine)');
  const SLIDE_TIME = 620;
  const PAUSE_TICKS = 10; // ten short waits of 25 ms
  let sliding = 0; // the running animation frame, or 0
  let arrived = -Infinity;
  let swallowing = false; // true from the start of a slide until its swipe has ended
  let lastSize = 0;
  let ticks = PAUSE_TICKS; // short waits finished since the last turn
  let ticking = false;

  // how fast the page is moving, in pixels per millisecond
  let speed = 0;
  let lastY = scrollY;
  let lastMove = 0;
  addEventListener(
    'scroll',
    () => {
      const now = performance.now();
      speed = now - lastMove < 100 ? (scrollY - lastY) / Math.max(now - lastMove, 8) : 0;
      lastY = scrollY;
      lastMove = now;
    },
    { passive: true },
  );

  function slideTo(target) {
    const started = performance.now();
    const travel = started - lastMove < 100 ? speed * SLIDE_TIME : 0;
    let from = null;
    let moving = 0; // 0: the page stands still, 1: it is already moving fast
    swallowing = true;
    const frame = (time) => {
      if (from === null) {
        // read the position only now: the page may have moved on since the wheel turned
        from = scrollY;
        moving = clamp(travel / (3 * (target - from)) || 0);
      }
      const k = clamp((time - started) / SLIDE_TIME);
      const fromRest = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
      const fromMotion = 1 - (1 - k) ** 3; // starts at the page's own speed and only slows down
      const eased = fromRest + (fromMotion - fromRest) * moving;
      const top = from + (target - from) * eased;
      scrollTo({ top, behavior: 'instant' });
      if (k < 1) {
        sliding = requestAnimationFrame(frame);
      } else {
        sliding = 0;
        arrived = performance.now();
      }
    };
    sliding = requestAnimationFrame(frame);
  }

  function stopSliding() {
    cancelAnimationFrame(sliding);
    sliding = 0;
  }

  // A pause is measured in many short waits instead of by the clock: when a slow computer
  // freezes, the clock runs on, but the waits stand still together with the turns.
  function tick() {
    ticks += 1;
    ticking = ticks < PAUSE_TICKS;
    if (ticking) setTimeout(tick, 25);
  }

  // A touchpad keeps sending smaller and smaller turns after your fingers have left it.
  // Those belong to the swipe that already moved the page, until there is a real pause.
  function isLeftover(time, size) {
    const since = time - arrived;
    // small sizes can repeat, because some touchpads round them: 21, 20, 20, 19 ...
    const fading = size < lastSize || (size === lastSize && size < 30);
    return ticks < PAUSE_TICKS && (since < 400 || fading || (since < 1800 && size < 30));
  }

  addEventListener(
    'wheel',
    (event) => {
      const size = Math.abs(event.deltaY);
      if (calm || !slides.matches || event.ctrlKey || !size || size < Math.abs(event.deltaX)) return;
      if (sideBar.contains(event.target) && sideBar.scrollHeight > sideBar.clientHeight) return;

      const time = performance.now();
      const leftover = swallowing && isLeftover(time, size);
      lastSize = size;
      ticks = 0;
      if (!ticking) {
        ticking = true;
        setTimeout(tick, 25);
      }
      if (sliding || leftover) {
        event.preventDefault();
        return;
      }
      swallowing = false; // from here on, the page scrolls normally until the next slide

      const vh = innerHeight;
      const down = event.deltaY > 0;
      for (const section of sections.slice(1)) {
        const top = Math.round(section.getBoundingClientRect().top);
        if (down && top > 1 && top <= vh + 1) {
          event.preventDefault();
          return slideTo(scrollY + top);
        }
        if (!down && top >= -1 && top < vh - 1) {
          event.preventDefault();
          return slideTo(scrollY + top - vh);
        }
      }
    },
    { passive: false },
  );
  // any other way of moving takes over at once
  for (const type of ['keydown', 'pointerdown', 'touchstart']) {
    addEventListener(type, stopSliding, { passive: true });
  }
})();
