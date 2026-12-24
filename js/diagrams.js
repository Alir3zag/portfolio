// System maps: boxes sketch themselves as you scroll, and each one can be selected.
(() => {
  'use strict';

  // Each box: label, column (0 = main, 1 = side), row, text, and mine: true for my part of a team project.
  // Each line: from box, to box, shape ('down', 'right', 'branch' or 'back').
  const MAPS = {
    klar: {
      boxes: [
        { label: 'Letter photo', column: 0, row: 0, text: 'A user uploads a photo or PDF of the letter.' },
        {
          label: 'FastAPI',
          column: 0,
          row: 1,
          text: 'The backend that receives the upload and runs the pipeline.',
          mine: true,
        },
        { label: 'OCR', column: 0, row: 2, text: 'Qwen-VL-OCR turns the picture into text.' },
        {
          label: 'ReAct agent',
          column: 0,
          row: 3,
          text: 'A LangGraph agent classifies the letter, finds deadlines and scores the risk.',
          mine: true,
        },
        { label: 'Web search', column: 1, row: 3, text: 'The agent can look things up with Tavily search.' },
        {
          label: 'Law search',
          column: 1,
          row: 4,
          text: 'ChromaDB returns the law paragraphs closest to the letter.',
          mine: true,
        },
        {
          label: 'Reply draft',
          column: 0,
          row: 4,
          text: 'A reply in formal German, with a document checklist.',
        },
      ],
      lines: [
        [0, 1, 'down'],
        [1, 2, 'down'],
        [2, 3, 'down'],
        [3, 4, 'right'],
        [3, 5, 'branch'],
        [3, 6, 'down'],
      ],
    },
    gh: {
      boxes: [
        { label: 'Your command', column: 0, row: 0, text: 'Run gh-analyzer with a repository name.' },
        {
          label: 'Cache',
          column: 0,
          row: 1,
          text: 'Answers from the last five minutes are reused, saving API calls.',
        },
        {
          label: 'GitHub API',
          column: 0,
          row: 2,
          text: 'Async requests, limited by a semaphore so they stay polite.',
        },
        {
          label: 'Analytics',
          column: 0,
          row: 3,
          text: 'Turns commits, issues, pull requests and releases into signals.',
        },
        {
          label: 'Health score',
          column: 0,
          row: 4,
          text: 'Five signals, weighted into a score from 0 to 100 and a grade.',
        },
        {
          label: 'AI summary',
          column: 1,
          row: 4,
          text: 'Optional: a written summary from Gemini, added to the report.',
        },
        { label: 'Report', column: 0, row: 5, text: 'Text, table or JSON output.' },
      ],
      lines: [
        [0, 1, 'down'],
        [1, 2, 'down'],
        [2, 3, 'down'],
        [3, 4, 'down'],
        [4, 5, 'right'],
        [4, 6, 'down'],
        [5, 6, 'back'],
      ],
    },
    gpu: {
      boxes: [
        {
          label: 'Scheduler',
          column: 0,
          row: 0,
          text: 'APScheduler runs one global scrape job on an interval.',
        },
        { label: '4 retailers', column: 0, row: 1, text: 'Newegg, Walmart, Amazon and eBay.' },
        { label: 'Database', column: 0, row: 2, text: 'PostgreSQL in production, SQLite on a laptop.' },
        { label: 'FastAPI', column: 1, row: 2, text: 'Login with JWT and bcrypt, plus rate limiting.' },
        { label: 'React app', column: 1, row: 3, text: 'Dashboard with price history charts.' },
        { label: 'Alert job', column: 0, row: 3, text: 'Compares new prices with old ones for each user.' },
        { label: 'Deal score', column: 0, row: 4, text: '0 to 100, graded A to D.' },
        { label: 'Email alert', column: 0, row: 5, text: 'Sends the good news.' },
      ],
      lines: [
        [0, 1, 'down'],
        [1, 2, 'down'],
        [2, 3, 'right'],
        [3, 4, 'down'],
        [2, 5, 'down'],
        [5, 6, 'down'],
        [6, 7, 'down'],
      ],
    },
  };

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (value) => Math.max(0, Math.min(1, value));

  // sizes inside the drawing, which is 400 units wide
  const WIDTH = 170;
  const HEIGHT = 50;
  const ROW = 84;
  const EDGE = 4;
  const COLUMNS = [EDGE, 400 - WIDTH - EDGE];

  function create(tag, attributes, parent) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    parent.append(element);
    return element;
  }

  const corner = (box) => ({ x: COLUMNS[box.column], y: EDGE + box.row * ROW });

  function linePath(from, to, shape) {
    const a = corner(from);
    const b = corner(to);
    const middle = HEIGHT / 2;
    switch (shape) {
      case 'right':
        return `M${a.x + WIDTH} ${a.y + middle}H${b.x}`;
      case 'branch':
        return `M${a.x + WIDTH} ${a.y + middle}H${(a.x + WIDTH + b.x) / 2}V${b.y + middle}H${b.x}`;
      case 'back':
        return `M${a.x + WIDTH / 2} ${a.y + HEIGHT}V${b.y + middle}H${b.x + WIDTH}`;
      default:
        return `M${a.x + WIDTH / 2} ${a.y + HEIGHT}V${b.y}`;
    }
  }

  for (const flow of document.querySelectorAll('.flow')) drawMap(flow);

  function drawMap(flow) {
    const svg = flow.querySelector('svg[data-map]');
    const map = MAPS[svg.dataset.map];
    const side = flow.querySelector('.side');
    const title = flow.querySelector('.info-title');
    const text = flow.querySelector('.info-text');
    const rows = Math.max(...map.boxes.map((box) => box.row));
    svg.setAttribute('viewBox', `0 0 400 ${EDGE * 2 + rows * ROW + HEIGHT}`);

    const tip = `tip-${svg.dataset.map}`;
    const marker = create(
      'marker',
      { id: tip, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' },
      create('defs', {}, svg),
    );
    create('path', { d: 'M0 0L10 5L0 10z', class: 'tip' }, marker);

    const lines = map.lines.map(([from, to, shape]) => ({
      to,
      y: corner(map.boxes[from]).y + HEIGHT,
      path: create(
        'path',
        { d: linePath(map.boxes[from], map.boxes[to], shape), class: 'edge', pathLength: 1 },
        svg,
      ),
    }));

    const nodes = map.boxes.map((box, index) => {
      const { x, y } = corner(box);
      const outline = `M${x} ${y}h${WIDTH}v${HEIGHT}h${-WIDTH}z`;
      const group = create(
        'g',
        {
          class: box.mine ? 'node mine' : 'node',
          role: 'button',
          tabindex: 0,
          'aria-pressed': 'false',
          'aria-label': box.mine ? `${box.label}, my part` : box.label,
        },
        svg,
      );
      create('path', { d: outline, class: 'fill' }, group);
      const ink = create('path', { d: outline, class: 'ink', pathLength: 1 }, group);
      create('text', { x: x + WIDTH / 2, y: y + 31, 'text-anchor': 'middle' }, group).textContent = box.label;
      group.addEventListener('click', () => {
        stop();
        select(index);
      });
      group.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        stop();
        select(index);
      });
      return { group, ink, y };
    });

    function select(index) {
      nodes.forEach(({ group }, i) => group.setAttribute('aria-pressed', String(i === index)));
      title.textContent = map.boxes[index].label;
      text.textContent = map.boxes[index].text;
      side.classList.add('chosen');
    }

    // ---------- sketching with the scroll position ----------

    let complete = calm;
    let waiting = false;

    function sketch() {
      waiting = false;
      const box = svg.getBoundingClientRect();
      if (!box.width) return; // still folded away
      const scale = box.width / 400;
      const vh = innerHeight;
      const atEnd = scrollY + vh >= document.documentElement.scrollHeight - 4;
      const amount = (y) =>
        complete || atEnd ? 1 : clamp((vh * 0.98 - (box.top + y * scale)) / (vh * 0.18));
      for (const { group, ink, y } of nodes) {
        const k = amount(y);
        group.style.opacity = clamp(k * 2.5);
        ink.style.strokeDashoffset = 1 - k;
      }
      for (const { path, y } of lines) {
        const k = amount(y);
        path.style.opacity = k ? 1 : 0;
        path.style.strokeDashoffset = 1 - k;
        if (k > 0.95) path.setAttribute('marker-end', `url(#${tip})`);
        else path.removeAttribute('marker-end');
      }
    }

    function requestSketch() {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(sketch);
    }

    addEventListener('scroll', requestSketch, { passive: true });
    addEventListener('resize', requestSketch);

    // ---------- "Play the flow": a dot travels along every line ----------

    const dot = create('circle', { r: 7, class: 'traveller' }, svg);
    let run = 0; // starting or stopping changes the number, which ends older runs

    function stop() {
      run++;
      dot.classList.remove('on');
    }

    function travel(index, id) {
      const { path, to } = lines[index];
      const length = path.getTotalLength();
      const time = calm ? 1 : 700;
      let started = 0;
      const frame = (now) => {
        if (id !== run) return;
        started ||= now;
        const k = clamp((now - started) / time);
        const point = path.getPointAtLength(k * length);
        dot.setAttribute('cx', point.x);
        dot.setAttribute('cy', point.y);
        dot.classList.add('on');
        if (k < 1) return requestAnimationFrame(frame);
        select(to);
        if (index + 1 === lines.length) return dot.classList.remove('on');
        setTimeout(() => id === run && travel(index + 1, id), 1100);
      };
      requestAnimationFrame(frame);
    }

    flow.querySelector('.play').addEventListener('click', () => {
      stop();
      complete = true;
      sketch();
      select(0);
      travel(0, run);
    });

    flow.addEventListener('opened', sketch);
    flow.addEventListener('closed', stop);
  }
})();
