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
  const orbit = document.querySelector('.orbit');
  let current = '';

  function showPlace(tops, vh, pageHeight) {
    const room = pageHeight - vh;
    const progress = room > 0 ? clamp(scrollY / room) : 0;
    let index = 0;
    tops.forEach((top, i) => {
      if (top <= vh * 0.4) index = i;
    });
    if (progress > 0.995) index = sections.length - 1;
    orbit.style.transform = `rotate(${progress * 360}deg)`;
    if (sections[index].id === current) return;
    current = sections[index].id;
    for (const link of links) {
      if (link.hash === `#${current}`) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  }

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
  const menu = document.querySelector('.side-bar');
  const SLIDE_TIME = 620;
  const PAUSE_TIME = 250;
  const PAUSE_FRAMES = 15; // the same 250 ms on a normal 60 Hz screen
  let sliding = 0; // the running animation frame, or 0
  let arrived = -Infinity;
  let lastTime = 0;
  let lastSize = 0;
  let frames = 0; // screen pictures drawn since the last turn
  let counting = false;

  function slideTo(target) {
    const from = scrollY;
    const started = performance.now();
    const frame = (time) => {
      const k = clamp((time - started) / SLIDE_TIME);
      const eased = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
      scrollTo({ top: from + (target - from) * eased, behavior: 'instant' });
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

  function countFrames() {
    frames += 1;
    counting = frames < PAUSE_FRAMES;
    if (counting) requestAnimationFrame(countFrames);
  }

  // A touchpad keeps sending smaller and smaller turns after your fingers have left it.
  // Those belong to the swipe that already moved the page, until there is a real pause.
  function isLeftover(time, size) {
    const since = time - arrived;
    // time alone is not enough: when a slow computer freezes, time passes but nothing is drawn
    const paused = time - lastTime > PAUSE_TIME && frames >= PAUSE_FRAMES;
    // some touchpads round the size, so a swipe ends like 3, 3, 2, 2, 1, 1
    const fading = size < lastSize || (size === lastSize && size < 12);
    return !paused && (since < 400 || fading || (since < 1800 && size < 30));
  }

  addEventListener(
    'wheel',
    (event) => {
      const size = Math.abs(event.deltaY);
      if (calm || !slides.matches || event.ctrlKey || !size || size < Math.abs(event.deltaX)) return;
      if (menu.contains(event.target) && menu.scrollHeight > menu.clientHeight) return;

      const time = performance.now();
      const leftover = isLeftover(time, size);
      lastTime = time;
      lastSize = size;
      frames = 0;
      if (!counting) {
        counting = true;
        requestAnimationFrame(countFrames);
      }
      if (sliding || leftover) {
        event.preventDefault();
        return;
      }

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
