// The name made of grains, in front of a drifting graph.
// Your pointer pulls both like a planet; holding the button makes a black hole.
// If anything here can't run, the plain <h1> underneath stays visible.
(() => {
  'use strict';

  const hero = document.querySelector('.hero');
  const canvas = document.getElementById('sky');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const NAME = 'ALIREZA';
  const NAME_Y = 0.34; // css/style.css puts the heading and the text at the same 34%
  const STEP = 1000 / 60; // the physics always runs 60 times a second, whatever the screen does
  const REACH = 170; // how close two graph nodes must be to get a line
  const RED = '#d8302f';

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hint = document.getElementById('hint');
  const holeButton = document.getElementById('hole');
  const motionButton = document.getElementById('motion');

  const font = (size) => `700 ${size}px "Chakra Petch", system-ui, sans-serif`;
  const clamp = (value) => Math.max(0, Math.min(1, value));

  let width = 0;
  let height = 0;
  let grains = [];
  let nodes = [];
  let packets = [];

  let pointer = null; // where the planet is, or null
  let inside = false; // is the mouse over the drawing?
  let holding = false;
  let demo = 0; // milliseconds left of the button's black hole
  let charge = 0; // grows while the black hole is open
  let letGo = 0; // timer that removes the planet after a touch

  // ---------- setting up ----------

  // same width as the text; leaves room for the dots on wide screens
  const columnWidth = () => Math.min(1040, width - (innerWidth >= 1100 ? 112 : 40));

  function build() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const density = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * density;
    canvas.height = height * density;
    ctx.setTransform(density, 0, 0, density, 0, 0);
    buildGraph();
    grains = readName();
    hero.classList.toggle('drawn', grains.length > 0);
  }

  // writes the name on a hidden canvas and puts a grain wherever there is ink
  function readName() {
    const paper = document.createElement('canvas');
    paper.width = width;
    paper.height = height;
    const pen = paper.getContext('2d');
    pen.font = font(100);
    const size = Math.min(280, (100 * columnWidth()) / pen.measureText(NAME).width);
    pen.font = font(size);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(NAME, width / 2, height * NAME_Y);
    const { data } = pen.getImageData(0, 0, width, height);
    if (data[3] || data[data.length - 1]) return []; // some privacy modes return noise: keep the heading

    const gap = Math.max(3, Math.round(size / 46));
    const found = [];
    for (let y = 0; y < height; y += gap) {
      for (let x = 0; x < width; x += gap) {
        if (data[(y * width + x) * 4 + 3] <= 128) continue;
        found.push({
          homeX: x,
          homeY: y,
          x,
          y,
          vx: 0,
          vy: 0,
          red: Math.random() < 0.07,
          driftX: (Math.random() - 0.5) * 2,
          driftY: Math.random(),
        });
      }
    }
    return found;
  }

  function buildGraph() {
    // about one node per 24,000 pixels, so phones get fewer and huge screens don't slow down
    const count = Math.min(80, Math.round((width * height) / 24000));
    packets = [];
    nodes = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: 0,
      vy: 0,
      driftX: (Math.random() - 0.5) * 0.36,
      driftY: (Math.random() - 0.5) * 0.36,
      radius: 1.5 + Math.random() * 2.5,
    }));
  }

  // ---------- moving ----------

  const centre = () => ({ x: width / 2, y: height * NAME_Y });
  const planet = () => (demo > 0 ? centre() : pointer);
  const isBlackHole = () => holding || demo > 0;

  function step() {
    const at = planet();
    const black = isBlackHole();
    if (black) {
      charge = Math.min(1, charge + 0.03);
    } else {
      if (charge > 0.3) explode(at || centre());
      charge = 0;
    }
    moveNodes(at, black);
    moveGrains(at, black);
    demo = Math.max(0, demo - STEP);
  }

  // letting go throws the grains outward
  function explode(from) {
    for (const p of grains) {
      const dx = p.x - from.x;
      const dy = p.y - from.y;
      const d = Math.hypot(dx, dy) || 1;
      const kick = 26 * charge * Math.exp(-d / 220) * (0.5 + Math.random());
      p.vx += (dx / d) * kick;
      p.vy += (dy / d) * kick;
    }
  }

  function moveGrains(at, black) {
    const radius = black ? 520 : 140;
    const core = black ? 34 : 24;
    // 0 at the top of the page, 1 when the drawing is almost scrolled away
    const away = clamp(-canvas.getBoundingClientRect().top / (height * 0.8));
    for (const p of grains) {
      let pull = 0;
      if (at) {
        const dx = at.x - p.x;
        const dy = at.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < radius) {
          pull = 1 - d / radius;
          const force = (black ? 1.5 : 1.1) * (0.35 + pull);
          const inward = d < core ? -1.6 : force;
          p.vx += (dx / d) * inward - (dy / d) * force * 0.95;
          p.vy += (dy / d) * inward + (dx / d) * force * 0.95;
        }
      }
      // a spring brings each grain home; scrolling moves "home" apart
      const spring = 0.018 * (1 - Math.min(1, pull * (black ? 3 : 1.8)));
      const homeX = p.homeX + (p.homeX - width / 2) * away * 0.5 + p.driftX * away * 260;
      const homeY = p.homeY + p.driftY * away * height * 0.7;
      const damping = pull ? 0.9 : 0.84;
      p.vx = (p.vx + (homeX - p.x) * spring) * damping;
      p.vy = (p.vy + (homeY - p.y) * spring) * damping;
      p.x += p.vx;
      p.y += p.vy;
    }
  }

  function moveNodes(at, black) {
    const radius = black ? 520 : 240;
    for (const n of nodes) {
      if (at) {
        const dx = at.x - n.x;
        const dy = at.y - n.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < radius && d > 40) {
          const force = (1 - d / radius) * (black ? 0.5 : 0.07);
          n.vx += (dx / d) * force - (dy / d) * force * 0.8;
          n.vy += (dy / d) * force + (dx / d) * force * 0.8;
        }
      }
      n.vx *= 0.95;
      n.vy *= 0.95;
      n.x = wrap(n.x + n.driftX + n.vx, width);
      n.y = wrap(n.y + n.driftY + n.vy, height);
    }
    // now and then a red packet of data travels along a line
    for (const packet of packets) packet.progress += 0.012;
    packets = packets.filter((packet) => packet.progress <= 1 && distance(packet.from, packet.to) <= REACH);
    if (packets.length < 3 && nodes.length > 1 && Math.random() < 0.02) {
      const from = nodes[Math.floor(Math.random() * nodes.length)];
      const to = nodes.find((n) => n !== from && distance(n, from) <= REACH);
      if (to) packets.push({ from, to, progress: 0 });
    }
  }

  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const wrap = (value, size) => (value < -30 ? size + 30 : value > size + 30 ? -30 : value);

  // ---------- drawing ----------

  function draw(time) {
    const at = planet();
    const black = isBlackHole();
    ctx.clearRect(0, 0, width, height);
    drawGrid(at, black ? 70 : 30);
    drawGraph();
    for (const p of grains) {
      ctx.fillStyle = p.red ? RED : Math.abs(p.vx) + Math.abs(p.vy) > 4 ? '#d4d5d9' : '#f2f2f3';
      ctx.fillRect(p.x, p.y, 2.2, 2.2);
    }
    if (at) drawPlanet(at, black, time);
  }

  // moves a point of the grid toward the planet
  function bend(x, y, at, strength) {
    if (!at) return [x, y];
    const dx = at.x - x;
    const dy = at.y - y;
    const d = Math.hypot(dx, dy) || 1;
    const shift = Math.min(strength * Math.exp((-d * d) / (10 * strength * strength)), d * 0.75);
    return [x + (dx / d) * shift, y + (dy / d) * shift];
  }

  function drawGrid(at, strength) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width + 32; x += 32) {
      for (let y = 0; y <= height + 16; y += 16) {
        ctx[y ? 'lineTo' : 'moveTo'](...bend(x + 0.5, y, at, strength));
      }
    }
    for (let y = 0; y <= height + 32; y += 32) {
      for (let x = 0; x <= width + 16; x += 16) {
        ctx[x ? 'lineTo' : 'moveTo'](...bend(x, y + 0.5, at, strength));
      }
    }
    ctx.stroke();
  }

  function drawGraph() {
    ctx.lineWidth = 1;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const d = distance(nodes[i], nodes[j]);
        if (d > REACH) continue;
        ctx.strokeStyle = `rgba(212, 213, 217, ${0.3 * (1 - d / REACH)})`;
        ctx.beginPath();
        ctx.moveTo(nodes[i].x, nodes[i].y);
        ctx.lineTo(nodes[j].x, nodes[j].y);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#5b5e66';
    for (const n of nodes) disc(n.x, n.y, n.radius);
    ctx.fillStyle = RED;
    for (const { from, to, progress } of packets) {
      disc(from.x + (to.x - from.x) * progress, from.y + (to.y - from.y) * progress, 2.6);
    }
  }

  function disc(x, y, radius) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlanet(at, black, time) {
    ctx.strokeStyle = RED;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(at.x, at.y, black ? 30 : 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(at.x, at.y, black ? 52 : 24, black ? 14 : 7, time / 600, 0, Math.PI * 2);
    ctx.stroke();
    if (black) {
      ctx.fillStyle = '#0b0b0c';
      disc(at.x, at.y, 22);
    }
    if (width < 800) return;
    const caught = grains.filter((p) => distance(p, at) < (black ? 520 : 140)).length;
    ctx.fillStyle = '#b0b2b8';
    ctx.font = '14px Archivo, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${caught} grains in orbit`, (width + columnWidth()) / 2, 34);
  }

  // ---------- running and pausing ----------

  let onScreen = true;
  let paused = calm;
  let request = 0;
  let previous = 0;
  let owed = 0;

  function loop(time) {
    request = requestAnimationFrame(loop);
    // at most 4 steps at once, so a slow moment doesn't turn into a jump
    owed = Math.min(owed + (previous ? time - previous : STEP), STEP * 4);
    previous = time;
    // screens are never exactly 60 Hz: the small allowance avoids a stutter
    while (owed >= STEP - 1) {
      step();
      owed -= STEP;
    }
    draw(time);
  }

  function refresh() {
    const run = onScreen && !paused;
    hero.classList.toggle('live', !paused);
    if (run && !request) {
      previous = 0;
      owed = 0;
      request = requestAnimationFrame(loop);
    } else if (!run && request) {
      cancelAnimationFrame(request);
      request = 0;
    }
  }

  // one quiet picture: every grain at home, no planet
  function drawStill() {
    pointer = null;
    holding = false;
    demo = 0;
    charge = 0;
    for (const p of grains) Object.assign(p, { x: p.homeX, y: p.homeY, vx: 0, vy: 0 });
    draw(0);
  }

  function setPaused(value) {
    paused = value;
    const label = paused ? 'Play the animation' : 'Pause the animation';
    motionButton.setAttribute('aria-label', label);
    motionButton.title = label;
    motionButton.classList.toggle('is-paused', paused);
    refresh();
    if (paused) drawStill();
  }

  // ---------- pointer, touch and buttons ----------

  const position = (event) => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  function release() {
    holding = false;
    if (!inside) pointer = null;
  }

  canvas.addEventListener('pointerenter', () => (inside = true));
  canvas.addEventListener('pointermove', (event) => {
    if (!paused) pointer = position(event);
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (paused || event.button !== 0) return;
    clearTimeout(letGo);
    pointer = position(event);
    holding = true;
  });
  canvas.addEventListener('pointerleave', () => {
    inside = false;
    if (!holding) pointer = null;
  });
  canvas.addEventListener('pointercancel', () => {
    inside = false;
    release();
  });
  addEventListener('pointerup', (event) => {
    if (!holding) return;
    if (event.pointerType === 'mouse') return release();
    holding = false;
    letGo = setTimeout(() => (pointer = null), 700);
  });
  addEventListener('blur', release);
  // a long press on a phone should make a black hole, not open a menu
  canvas.addEventListener('contextmenu', (event) => {
    if (event.pointerType !== 'mouse') event.preventDefault();
  });

  holeButton.addEventListener('click', () => {
    if (paused) setPaused(false);
    demo = 1800;
  });
  motionButton.addEventListener('click', () => setPaused(!paused));

  // ---------- start ----------

  function start() {
    build();
    if (!calm) {
      if (matchMedia('(pointer: coarse)').matches) {
        hint.textContent = 'Your finger is a planet. Touch and hold to turn it into a black hole.';
      }
      hint.hidden = false;
      holeButton.hidden = false;
      motionButton.hidden = false;
    }
    setPaused(paused);

    // stop drawing when the graph can't be seen; only touching the edge of the screen doesn't count
    const visible = 0.01;
    new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.intersectionRatio >= visible;
        refresh();
      },
      { threshold: visible },
    ).observe(canvas);

    new ResizeObserver(() => {
      if (canvas.clientWidth === width && canvas.clientHeight === height) return;
      build();
      if (paused) drawStill();
    }).observe(canvas);
  }

  document.fonts.load(font(100)).then(start, start);
})();
