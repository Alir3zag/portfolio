// A small local web server for trying the site: npm start, or npm start dist
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? '.');
const port = Number(process.env.PORT ?? 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
};

// use the production headers when they exist, so problems show up here first
const rules = [];
const headerFile = path.join(root, '_headers');
if (existsSync(headerFile)) {
  for (const block of readFileSync(headerFile, 'utf8').trim().split('\n\n')) {
    const [source, ...lines] = block.split('\n');
    const headers = lines.map((line) =>
      line
        .trim()
        .split(/:\s(.*)/s)
        .slice(0, 2),
    );
    rules.push({ matches: (url) => url.startsWith(source.replace('*', '')), headers });
  }
}

function findFile(url) {
  let file;
  try {
    file = path.join(root, path.normalize(decodeURIComponent(url)));
  } catch {
    return null;
  }
  if (file !== root && !file.startsWith(root + path.sep)) return null;
  if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
  return existsSync(file) ? file : null;
}

createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  let file = findFile(pathname);
  let status = 200;
  if (!file) {
    status = 404;
    file = path.join(root, '404.html');
    if (!existsSync(file)) return response.writeHead(404).end('Not found');
  }
  for (const rule of rules.filter((item) => item.matches(pathname))) {
    for (const [key, value] of rule.headers) response.setHeader(key, value);
  }
  response.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'application/octet-stream');
  response.setHeader('Accept-Ranges', 'bytes');

  // browsers ask for videos in pieces; Safari refuses to play them otherwise
  const { size } = statSync(file);
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
  if (status === 200 && range && Number(range[1]) < size) {
    const start = Number(range[1]);
    const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    response.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': end - start + 1,
    });
    return createReadStream(file, { start, end }).pipe(response);
  }
  response.writeHead(status, { 'Content-Length': size });
  createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port}`));
