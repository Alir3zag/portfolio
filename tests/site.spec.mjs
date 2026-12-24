import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const SECTIONS = ['home', 'about', 'projects', 'experience', 'contact'];
const PROJECTS = ['klar', 'gh-analyzer', 'gpu-tracker'];
const isPhone = (info) => ['android', 'iphone'].includes(info.project.name);

const jump = (page, id) =>
  page.evaluate((name) => document.getElementById(name).scrollIntoView({ behavior: 'instant' }), id);
const topOf = (page, selector) =>
  page.evaluate((name) => Math.round(document.querySelector(name).getBoundingClientRect().top), selector);
const openDetails = async (page, id) => {
  // by keyboard, because the page may still be gliding; clicking is tested separately
  await page.locator(`[aria-controls="${id}-details"]`).press('Enter');
  await expect(page.locator(`#${id}-details`)).toBeVisible();
};

let problems;
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('pageerror', (error) => problems.push(`error: ${error.message}`));
  page.on('console', (message) => message.type() === 'error' && problems.push(`console: ${message.text()}`));
  page.on('requestfailed', (request) => {
    // browsers cancel video downloads they no longer need
    if (request.resourceType() !== 'media') problems.push(`failed: ${request.url()}`);
  });
});
test.afterEach(() => expect(problems).toEqual([]));

test.describe('page', () => {
  test('sends security headers and a policy', async ({ request }) => {
    const response = await request.get('/');
    const headers = response.headers();
    expect(headers['content-security-policy']).toContain("default-src 'none'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['strict-transport-security']).toBeTruthy();
    expect(await response.text()).toContain('http-equiv="Content-Security-Policy"');
  });

  test('puts only visitor files online', async ({ request }) => {
    for (const file of [
      'CLAUDE.md',
      'README.md',
      'package.json',
      'vercel.json',
      '.gitignore',
      'tests/site.spec.mjs',
    ]) {
      expect((await request.get(`/${file}`)).status(), file).toBe(404);
    }
  });

  test('wrong addresses show a helpful page', async ({ page }) => {
    const response = await page.goto('/some/old/link');
    expect(response.status()).toBe(404);
    await page.getByRole('link', { name: 'Go to the home page' }).click();
    await expect(page).toHaveTitle('Alireza Eftekhar, AI and backend developer');
    problems = problems.filter((problem) => !problem.includes('404'));
  });

  for (const width of [320, 390, 600, 768, 901, 1100, 1280, 1920]) {
    test(`never scrolls sideways at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      for (const id of PROJECTS) await openDetails(page, id);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  }

  test('links to the right places', async ({ page }) => {
    await page.goto('/');
    const contact = page.locator('#contact');
    await expect(contact.getByRole('link', { name: 'aeftekhar@constructor.university' })).toHaveAttribute(
      'href',
      'mailto:aeftekhar@constructor.university',
    );
    await expect(contact.getByRole('link', { name: /linkedin/ })).toHaveAttribute(
      'href',
      'https://www.linkedin.com/in/alireza-eftekhar',
    );
    await expect(contact.getByRole('link', { name: /github/ })).toHaveAttribute(
      'href',
      'https://github.com/Alir3zag',
    );
  });
});

test.describe('moving around', () => {
  test('the menu goes to every section and marks it', async ({ page }, info) => {
    await page.goto('/');
    for (const id of [...SECTIONS].reverse()) {
      if (isPhone(info)) await page.getByRole('button', { name: 'Open the menu' }).click();
      const link = page.locator(`.menu a[href="#${id}"]`);
      await link.click();
      await expect(link).toHaveAttribute('aria-current', 'true');
      await expect(page.locator('.menu [aria-current]')).toHaveCount(1);
    }
  });

  test('on phones the side menu slides in and out', async ({ page }, info) => {
    test.skip(!isPhone(info), 'computers always show the menu');
    await page.goto('/');
    const menu = page.locator('.side-bar');
    const open = page.getByRole('button', { name: 'Open the menu' });
    await expect(menu).toBeHidden();

    await open.click();
    await expect(menu).toBeInViewport({ ratio: 0.99 });
    await expect(menu.locator('.face img')).toBeVisible();
    await expect(menu.getByRole('link', { name: 'GitHub' })).toBeVisible();
    await expect(menu.getByRole('link', { name: 'LinkedIn' })).toBeVisible();
    expect(await page.evaluate(() => document.querySelector('main').inert)).toBe(true);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    await page.getByRole('button', { name: 'Close the menu' }).click();
    await expect(menu).toBeHidden();
    await open.click();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await open.click();
    await page.locator('#shade').click({ position: { x: 15, y: 300 } });
    await expect(menu).toBeHidden();
    expect(await page.evaluate(() => document.querySelector('main').inert)).toBe(false);
  });

  test('photos show their colours where nobody can hover', async ({ page }) => {
    await page.goto('/');
    const mouse = await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches);
    test.skip(mouse, 'with a mouse, the colours show on hover');
    for (const photo of ['.portrait img', '.shot img']) {
      await expect(page.locator(photo).first()).toHaveCSS('filter', 'none');
    }
  });

  test('a shared link opens at its section', async ({ page }) => {
    await page.goto('/#contact');
    await expect(page.locator('.menu a[href="#contact"]')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('#contact h2')).toBeInViewport();
  });

  test('keyboard users can skip the menu', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Safari only tabs to links when the person turns that on');
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
  });

  test('one turn of the wheel slides exactly one section', async ({ page }, info) => {
    test.skip(isPhone(info), 'phones have no wheel');
    await page.goto('/');
    await page.mouse.move(500, 400);
    await page.mouse.wheel(0, 120);
    await expect.poll(() => topOf(page, '#about')).toBe(0);
    await page.waitForTimeout(700);
    await page.mouse.wheel(0, -120);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  });

  // one touchpad swipe: movement that fades out; returns the longest gap between two turns
  const swipe = (page, options) =>
    page.evaluate(async ({ gap = 16, whole = false, freezes = false }) => {
      let last = performance.now();
      let longest = 0;
      let turns = 0;
      for (let size = 90; size > 1; size *= 0.955) {
        longest = Math.max(longest, performance.now() - last);
        last = performance.now();
        const deltaY = whole ? Math.ceil(size) : size;
        document.body.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }));
        turns += 1;
        if (freezes && turns % 12 === 0) while (performance.now() - last < 400);
        await new Promise((done) => setTimeout(done, gap));
      }
      return Math.round(longest);
    }, options);

  for (const [name, options] of [
    ['on a fast computer', {}],
    ['on a slow computer', { gap: 45 }],
    ['when the computer freezes for a moment', { freezes: true }],
    ['with a touchpad that rounds its numbers', { gap: 40, whole: true }],
    ['with rounded numbers on a very slow computer', { gap: 90, whole: true }],
  ]) {
    test(`a long swipe does not skip a section ${name}`, async ({ page }, info) => {
      test.skip(isPhone(info), 'phones have no wheel');
      test.slow(); // a swipe on a slow computer takes a while
      await page.goto('/');
      const longest = await swipe(page, options);
      await page.waitForTimeout(800);
      expect(await topOf(page, '#about'), `longest gap: ${longest} ms`).toBe(0);
    });
  }

  test('a long section scrolls freely until the swipe ends', async ({ page }, info) => {
    test.skip(isPhone(info), 'phones have no wheel');
    test.slow();
    await page.goto('/');
    await jump(page, 'about');
    await page.mouse.move(500, 400);
    await page.mouse.wheel(0, 120);
    await expect.poll(() => topOf(page, '#projects')).toBe(0);
    await page.waitForTimeout(1000);

    // quickly faster, then slowly fading out: every turn has to move the page
    const sizes = [4, 12, 26, 40, 36, 32, 29, 26, 23, 21, 19, 17, 15, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
    for (const size of sizes) await page.mouse.wheel(0, size);
    const sent = sizes.reduce((sum, size) => sum + size, 0);
    await expect.poll(() => topOf(page, '#projects')).toBeLessThanOrEqual(-sent * 0.95);
  });

  test('a second swipe after a pause goes one section on', async ({ page }, info) => {
    test.skip(isPhone(info), 'phones have no wheel');
    await page.goto('/');
    await swipe(page, {});
    await page.waitForTimeout(800);
    await swipe(page, {});
    await page.waitForTimeout(800);
    expect(await topOf(page, '#projects')).toBe(0);
  });
});

test.describe('home', () => {
  test('draws the name and can be paused', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.hero')).toHaveClass(/drawn/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Alireza Eftekhar');
    const picture = () => page.evaluate(() => document.getElementById('sky').toDataURL());

    const before = await picture();
    await expect.poll(async () => (await picture()) !== before).toBe(true);

    await page.getByRole('button', { name: 'Pause the animation' }).click();
    const paused = await picture();
    await page.waitForTimeout(300);
    expect(await picture()).toBe(paused);

    await page.getByRole('button', { name: 'Make a black hole' }).click();
    await expect(page.getByRole('button', { name: 'Pause the animation' })).toBeVisible();
    await expect.poll(async () => (await picture()) !== paused).toBe(true);
  });

  test('the graph rests while another section fills the screen', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.hero')).toHaveClass(/drawn/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Alireza Eftekhar');
    const moves = async () => {
      const picture = () => page.evaluate(() => document.getElementById('sky').toDataURL());
      const before = await picture();
      await page.waitForTimeout(300);
      return (await picture()) !== before;
    };
    await expect.poll(moves).toBe(true);
    await jump(page, 'about');
    expect(await topOf(page, '#about')).toBe(0);
    await expect.poll(moves).toBe(false);
    await jump(page, 'home');
    await expect.poll(moves).toBe(true);
  });

  test('the planet leaves when the mouse is released outside', async ({ page }, info) => {
    test.skip(isPhone(info), 'needs a mouse');
    await page.goto('/');
    await expect(page.locator('.hero')).toHaveClass(/drawn/);
    const redNear = () =>
      page.evaluate(() => {
        const sky = document.getElementById('sky');
        const ratio = sky.width / sky.clientWidth;
        const area = sky.getContext('2d').getImageData(970 * ratio, 560 * ratio, 70 * ratio, 80 * ratio).data;
        let count = 0;
        for (let i = 0; i < area.length; i += 4) if (area[i] > 180 && area[i + 1] < 90) count++;
        return count;
      });
    await page.mouse.move(1000, 600);
    await page.mouse.down();
    await page.waitForTimeout(200);
    expect(await redNear()).toBeGreaterThan(60);
    await page.mouse.move(1150, 600, { steps: 4 });
    await page.mouse.up();
    await expect.poll(redNear, { timeout: 8000 }).toBeLessThan(60);
  });
});

test.describe('projects', () => {
  test('the Klar scene plays forward and backward', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const scene = page.locator('.scene');
    const scan = () => scene.evaluate((element) => Number(element.style.getPropertyValue('--scan')));
    const place = (offset) =>
      page.evaluate((screens) => {
        const top = document.querySelector('.scrub').getBoundingClientRect().top + scrollY;
        scrollTo({ top: top + screens * innerHeight, behavior: 'instant' });
      }, offset);
    await place(-0.95);
    await expect.poll(scan).toBe(0);
    await place(0.8);
    await expect.poll(scan).toBe(1);
    await expect(page.locator('.step .on')).toHaveText('Now you know what to do.');
    await place(-0.95);
    await expect.poll(scan).toBe(0);
  });

  for (const id of PROJECTS) {
    test(`${id}: details open into view, and every box works`, async ({ page }) => {
      await page.goto('/');
      await jump(page, id);
      const button = page.locator(`[aria-controls="${id}-details"]`);
      const panel = page.locator(`#${id}-details`);
      await expect(panel).toBeHidden();
      await button.click();
      await expect(button).toHaveAttribute('aria-expanded', 'true');
      await expect(panel.locator('h4').first()).toBeInViewport();

      const boxes = panel.locator('.node');
      for (let i = 0; i < (await boxes.count()); i++) {
        await boxes.nth(i).focus();
        await page.keyboard.press(i % 2 ? 'Enter' : 'Space');
        await expect(boxes.nth(i)).toHaveAttribute('aria-pressed', 'true');
        const label = (await boxes.nth(i).getAttribute('aria-label')).replace(', my part', '');
        await expect(panel.locator('.info-title')).toHaveText(label);
      }
      await boxes.first().click();
      await expect(panel.locator('[aria-pressed="true"]')).toHaveCount(1);

      await button.click();
      await expect(panel).toBeHidden();
      await expect(button).toHaveText('See how it works');
    });
  }

  test('"Play the flow" runs to the end', async ({ page }) => {
    await page.goto('/');
    await openDetails(page, 'klar');
    const panel = page.locator('#klar-details');
    await panel.getByRole('button', { name: 'Play the flow' }).click();
    await expect(panel.locator('.info-title')).toHaveText('Reply draft', { timeout: 20_000 });
    await expect(panel.locator('.traveller')).not.toHaveClass(/on/);
  });

  test('the videos load', async ({ page }) => {
    test.skip(!!process.env.CHROMIUM_PATH, 'this Chromium has no MP4 support');
    await page.goto('/');
    for (const id of ['gh-analyzer', 'gpu-tracker']) {
      await openDetails(page, id);
      const video = page.locator(`#${id}-details video`);
      // Safari on iPhone stops videos that are off the screen
      await video.scrollIntoViewIfNeeded();
      await video.evaluate((element) => element.play());
      const loaded = () => video.evaluate((element) => element.readyState >= 2 && element.videoWidth > 0);
      await expect.poll(loaded).toBe(true);
    }
  });
});

test.describe('contact', () => {
  test('copies the address', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium lets a test read the clipboard');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/#contact');
    await page.getByRole('button', { name: 'Copy' }).click();
    await expect(page.locator('#said')).toHaveText('Copied. Go on, write something.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      'aeftekhar@constructor.university',
    );
  });

  test('selects the address when copying is blocked', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await page.goto('/#contact');
    await page.getByRole('button', { name: 'Copy' }).click();
    await expect(page.locator('#said')).toContainText('The address is selected');
    expect(await page.evaluate(() => getSelection().toString().trim())).toBe(
      'aeftekhar@constructor.university',
    );
  });
});

test.describe('for everyone', () => {
  test('has no accessibility violations', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    for (const id of PROJECTS) await openDetails(page, id);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0].html}`)).toEqual([]);
  });

  test('respects reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('.hero')).toHaveClass(/drawn/);
    await expect(page.getByRole('button', { name: 'Make a black hole' })).toBeHidden();
    await expect(page.locator('.letter')).toBeHidden();
    // the mouse arrow must stay visible when no planet replaces it
    expect(await page.locator('#sky').evaluate((element) => getComputedStyle(element).cursor)).not.toBe(
      'none',
    );
    const picture = () => page.evaluate(() => document.getElementById('sky').toDataURL());
    const before = await picture();
    await page.waitForTimeout(300);
    expect(await picture()).toBe(before);
  });

  test('works without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('http://localhost:4173/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.hero h1')).toHaveCSS('opacity', '1');
    await expect(page.locator('#klar-details')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copy' })).toBeHidden();
    await context.close();
  });
});
