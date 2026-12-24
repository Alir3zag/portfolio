# Alireza Eftekhar, portfolio

One page, drawn like a technical drawing in graphite and red. Plain HTML, CSS and JavaScript, without a framework.

## Open it

Double-click `index.html`. Nothing to install.

## What is where

| File                          | What it is                                                     |
| ----------------------------- | -------------------------------------------------------------- |
| `index.html`                  | The whole page: home, about, projects, experience, contact     |
| `css/style.css`               | Colours, fonts and layout, also for phones and printing        |
| `css/noscript.css`            | Small fixes for visitors without JavaScript                    |
| `js/particles.js`             | The name made of grains and the moving graph behind it         |
| `js/page.js`                  | Menu, dots, project details, section slides and the Klar scene |
| `js/diagrams.js`              | The system maps and their text                                 |
| `js/copy.js`                  | The copy-email button                                          |
| `assets/`                     | Fonts, licences, pictures and videos                           |
| `404.html`, `css/404.css`     | The page for wrong addresses                                   |
| `scripts/build.mjs`           | Makes `dist/`, the folder that goes online                     |
| `vercel.json`                 | Hosting settings and security headers                          |
| `tests/`, `.github/workflows` | Automatic checks, run by GitHub after every push               |

## Put it online

The folder to publish is `dist/`, never this one: it leaves out notes, tests and settings.

- **Vercel:** import the repository. `vercel.json` sets everything up.
- **Cloudflare Pages or Netlify:** build command `node scripts/build.mjs`, output folder `dist`, and an
  environment variable `SITE_URL` with your web address, such as `https://example.com`.

`SITE_URL` makes the preview picture work when someone shares your link. Vercel fills it in by itself.

## Check it

Needs [Node.js](https://nodejs.org) 20 or newer.

```
npm ci                    install the test tools
npx playwright install    download the test browsers (once)
npm test                  code checks, build, and tests in Chrome, Firefox, Safari and two phones
npm start                 try the page at http://localhost:4173
```

## Change the photo

Replace these files in `assets/media` and keep their names and sizes: `me.webp` (800 x 1000), `me-400.webp`
(400 x 500) and `me-small.webp` (320 x 320).

## Credits

Fonts: Chakra Petch and Archivo (SIL Open Font License). Icons: Tabler Icons (MIT).
