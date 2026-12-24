// Makes the folder that goes online: npm run build
//
//   * copies only the files visitors need into dist/ (no notes, tests or settings)
//   * stops if a link, picture or script is missing
//   * adds a security policy and short codes that change when a file changes, so browsers can cache safely
//   * with SITE_URL set, adds the full web address to the link preview and writes sitemap.xml
//
//   SITE_URL=https://example.com npm run build
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const PUBLIC = ['index.html', '404.html', 'favicon.svg', 'robots.txt', 'css', 'js', 'assets'];

const { SITE_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
const address = SITE_URL || (VERCEL_PROJECT_PRODUCTION_URL && `https://${VERCEL_PROJECT_PRODUCTION_URL}`);
const site = address ? new URL(address).href.replace(/\/$/, '') : '';

const read = (name) => readFileSync(path.join(dist, name), 'utf8');
const write = (name, text) => writeFileSync(path.join(dist, name), text);

function fail(message) {
  console.error(`Build stopped: ${message}`);
  process.exit(1);
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const name of PUBLIC) cpSync(path.join(root, name), path.join(dist, name), { recursive: true });

// ---------- check every local link ----------

const isLocal = (link) => !/^(https?:|mailto:|data:|#)/.test(link);

function checkFile(link, from) {
  const file = path.join(dist, link.startsWith('/') ? '' : path.dirname(from), link.split(/[?#]/)[0] || '.');
  if (!existsSync(file)) fail(`${from} points to ${link}, which does not exist`);
}

function linksIn(html) {
  const single = [...html.matchAll(/\s(?:src|href|data-poster)="([^"]+)"/g)].map((match) => match[1]);
  const sets = [...html.matchAll(/\ssrcset="([^"]+)"/g)].flatMap((match) =>
    match[1].split(',').map((part) => part.trim().split(/\s+/)[0]),
  );
  return [...single, ...sets];
}

for (const page of ['index.html', '404.html']) {
  const html = read(page);
  linksIn(html)
    .filter(isLocal)
    .forEach((link) => checkFile(link, page));
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) {
    if (!ids.has(id)) fail(`${page} links to #${id}, which does not exist`);
  }
}
for (const name of readdirSync(path.join(dist, 'css'))) {
  for (const [, link] of read(`css/${name}`).matchAll(/url\('([^']+)'\)/g)) checkFile(link, `css/${name}`);
}

// ---------- index.html for production ----------

const settings = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const policy = settings.headers[0].headers.find((header) => header.key === 'Content-Security-Policy').value;
// browsers ignore frame-ancestors outside real headers and complain about it
const metaPolicy = policy.replace(/;\s*frame-ancestors[^;]*/, '');

const codes = new Map();
function withCode(link) {
  if (!codes.has(link)) {
    const hash = createHash('sha256')
      .update(readFileSync(path.join(dist, link)))
      .digest('hex');
    codes.set(link, `${link}?v=${hash.slice(0, 8)}`);
  }
  return codes.get(link);
}

let html = read('index.html')
  .replace(/\n\s*<meta\s+name="claude:search"[^>]*>/, '')
  .replace(/(?<=[\s",])(?:css|js|assets)\/[\w./-]+\.(?:css|js|webp|mp4|png)(?=[\s",])/g, withCode)
  .replace(
    /(<meta charset="utf-8" \/>)/,
    `$1\n    <meta http-equiv="Content-Security-Policy" content="${metaPolicy}" />`,
  );

const fonts = ['chakra-petch-latin-700-normal', 'archivo-latin-400-normal'];
const extra = fonts.map(
  (font) =>
    `<link rel="preload" href="assets/fonts/${font}.woff2" as="font" type="font/woff2" crossorigin />`,
);
if (site) {
  extra.push(`<link rel="canonical" href="${site}/" />`, `<meta property="og:url" content="${site}/" />`);
  html = html.replace(/(property="og:image"\s+content=")/, `$1${site}/`);
  write('robots.txt', `${read('robots.txt').trim()}\n\nSitemap: ${site}/sitemap.xml\n`);
  write(
    'sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${site}/</loc></url>\n</urlset>\n`,
  );
}
html = html.replace('</head>', `  ${extra.join('\n    ')}\n  </head>`);
write('index.html', html);

write(
  '404.html',
  read('404.html').replace(/"\/(css\/[\w-]+\.css)"/g, (_, link) => `"/${withCode(link)}"`),
);

// ---------- the same headers for Cloudflare Pages and Netlify ----------

const headers = settings.headers.flatMap(({ source, headers: list }) => {
  const group = source.match(/^\/\(([a-z|]+)\)\/\(\.\*\)$/);
  const paths = group ? group[1].split('|').map((name) => `/${name}/*`) : ['/*'];
  return paths.map((name) => [name, ...list.map(({ key, value }) => `  ${key}: ${value}`)].join('\n'));
});
write('_headers', `${headers.join('\n\n')}\n`);

// ---------- report ----------

const sizeOf = (name) => {
  const file = path.join(dist, name);
  if (!statSync(file).isDirectory()) return statSync(file).size;
  return readdirSync(file).reduce((sum, child) => sum + sizeOf(path.join(name, child)), 0);
};
console.log(`Built dist/ (${Math.round(sizeOf('.') / 1024)} KB)${site ? ` for ${site}` : ''}.`);
if (!site) console.log('Tip: set SITE_URL to your web address so shared links show the preview picture.');
