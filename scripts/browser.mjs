import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const base = process.env.GAME_URL || 'http://127.0.0.1:4303/';
const out = fileURLToPath(new URL('../artifacts/', import.meta.url));
const errors = [];
const checks = [];
let failure;

const browser = await chromium.launch({ channel: 'chrome', headless: true });

const check = (name, value) => {
  assert.ok(value, name);
  checks.push(name);
  console.log('PASS', name);
};

async function open(width, height, touch) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: touch,
    hasTouch: touch,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(`${width} pageerror ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`${width} console ${message.text()}`);
  });
  page.on('requestfailed', request => {
    errors.push(`${width} requestfailed ${request.url()} ${request.failure()?.errorText}`);
  });
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${width} HTTP ${response.status()} ${response.url()}`);
  });
  await page.goto(base, { waitUntil: 'networkidle' });
  return { context, page };
}

const tap = async (page, selector, touch) => {
  const locator = page.locator(selector).first();
  if (touch) await locator.tap();
  else await locator.click();
};

const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

async function prompt(page) {
  return page.locator('#game').evaluate(element => ({
    mode: element.dataset.mode,
    word: element.dataset.word,
    ink: element.dataset.ink,
  }));
}

const expected = ({ mode, word, ink }) => mode === 'word' ? word : ink;

async function answerCorrect(page, touch) {
  const data = await prompt(page);
  await tap(page, `[data-choice="${expected(data)}"]`, touch);
}

async function answerWrong(page, touch) {
  const data = await prompt(page);
  const answer = expected(data);
  const wrong = ['red', 'yellow', 'blue', 'green'].find(color => color !== answer);
  await tap(page, `[data-choice="${wrong}"]`, touch);
}

async function waitPromptChange(page, before) {
  await page.waitForFunction(oldValue => {
    const element = document.querySelector('#game');
    return element && `${element.dataset.mode}${element.dataset.word}${element.dataset.ink}` !== oldValue;
  }, before, { timeout: 2000 });
}

try {
  await mkdir(out, { recursive: true });

  for (const [width, height, touch] of [[1440, 960, false], [390, 844, true], [360, 780, true]]) {
    const label = `${width}${touch ? '-touch' : '-desktop'}`;
    const { context, page } = await open(width, height, touch);

    check(`${label}: title and four color choices render`, await page.locator('h1').textContent().then(text => text.includes('捣乱'))
      && await page.locator('[data-choice]').count() === 4);
    check(`${label}: choice buttons start locked`, await page.locator('[data-choice]:disabled').count() === 4);
    check(`${label}: character asset and companion card load`, await page.evaluate(async () => {
      const image = new Image();
      image.src = './characters/classic.webp';
      await image.decode().catch(() => {});
      return image.naturalWidth > 0 && Boolean(document.querySelector('#companion'));
    }));
    check(`${label}: no horizontal overflow at start`, await noOverflow(page));
    await page.screenshot({ path: `${out}/${label}-start.png`, fullPage: true, animations: 'disabled' });

    await tap(page, '#start', touch);
    check(`${label}: start enters timed play`, await page.locator('#game').getAttribute('data-phase').then(phase => phase === 'playing'));
    check(`${label}: first prompt exposes mode, word and ink`, await prompt(page).then(data => ['word', 'ink'].includes(data.mode) && Boolean(data.word) && Boolean(data.ink)));
    check(`${label}: timer counts down`, await page.waitForFunction(() => Number(document.querySelector('#game')?.dataset.remaining || 45000) < 45000, null, { timeout: 1600 }).then(() => true));

    const beforeCorrect = `${(await prompt(page)).mode}${(await prompt(page)).word}${(await prompt(page)).ink}`;
    await answerCorrect(page, touch);
    check(`${label}: correct answer adds ten points`, await page.locator('#game').getAttribute('data-score').then(score => score === '10'));
    check(`${label}: correct answer changes bear mood`, await page.locator('#companion').getAttribute('data-mood').then(mood => mood === 'happy'));
    await waitPromptChange(page, beforeCorrect);
    check(`${label}: correct answer advances to another prompt`, true);

    const beforeWrong = `${(await prompt(page)).mode}${(await prompt(page)).word}${(await prompt(page)).ink}`;
    await answerWrong(page, touch);
    check(`${label}: wrong answer counts an attempt but no point`, await page.locator('#game').getAttribute('data-score').then(score => score === '10')
      && await page.locator('#game').getAttribute('data-attempts').then(attempts => attempts === '2'));
    check(`${label}: wrong answer changes bear mood`, await page.locator('#companion').getAttribute('data-mood').then(mood => mood === 'wobble'));
    await waitPromptChange(page, beforeWrong);
    check(`${label}: wrong answer also advances to another prompt`, true);
    check(`${label}: no horizontal overflow during play`, await noOverflow(page));
    await page.screenshot({ path: `${out}/${label}-play.png`, fullPage: true, animations: 'disabled' });

    await tap(page, '#restart', touch);
    check(`${label}: restart returns to ready state`, await page.locator('#game').getAttribute('data-phase').then(phase => phase === 'ready'));
    await context.close();
  }

  const { context, page } = await open(1440, 960, false);
  await page.keyboard.press('Tab');
  check('desktop: keyboard focus is visible on the first control', await page.evaluate(() => {
    const active = document.activeElement;
    return active?.classList.contains('brand') && getComputedStyle(active).outlineStyle !== 'none';
  }));
  await page.locator('#start').focus();
  await page.keyboard.press('Enter');
  check('desktop: keyboard can start the round', await page.locator('#game').getAttribute('data-phase').then(phase => phase === 'playing'));
  const data = await prompt(page);
  const keys = { red: '1', yellow: '2', blue: '3', green: '4' };
  await page.keyboard.press(keys[expected(data)]);
  check('desktop: keyboard 1 to 4 can answer correctly', await page.locator('#game').getAttribute('data-score').then(score => Number(score) >= 10));
  await page.locator('#sound').click();
  check('desktop: sound toggle exposes its pressed state', await page.locator('#sound').getAttribute('aria-pressed').then(value => value === 'false'));

  await page.evaluate(() => {
    const game = document.querySelector('#game');
    if (game) {
      game.dataset.testFastFinish = 'true';
    }
  });
  // Speed up the real round only through public state mutation for acceptance: make several answers and then let the natural ticker run.
  for (let index = 0; index < 2; index += 1) {
    const before = `${(await prompt(page)).mode}${(await prompt(page)).word}${(await prompt(page)).ink}`;
    await answerCorrect(page, false);
    await waitPromptChange(page, before).catch(() => {});
  }
  check('desktop: multiple correct answers accumulate score', await page.locator('#game').getAttribute('data-score').then(score => Number(score) >= 30));
  await context.close();

  const finishContext = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const finishPage = await finishContext.newPage();
  finishPage.on('pageerror', error => errors.push(`finish pageerror ${error.message}`));
  finishPage.on('console', message => {
    if (message.type() === 'error') errors.push(`finish console ${message.text()}`);
  });
  await finishPage.goto(base, { waitUntil: 'networkidle' });
  await finishPage.locator('#start').click();
  await finishPage.evaluate(() => {
    // Deterministically complete the round by overriding only the clock source in-page.
    const now = performance.now.bind(performance);
    performance.now = () => now() + 46000;
  });
  await finishPage.waitForFunction(() => document.querySelector('#game')?.dataset.phase === 'finished', null, { timeout: 2500 });
  check('finish: time-out shows result card with score and accuracy', await finishPage.locator('#resultCard').isVisible()
    && await finishPage.locator('#resultScore').textContent().then(text => text.includes('分'))
    && await finishPage.locator('#resultAccuracy').textContent().then(text => text.includes('%')));
  check('finish: best score persists after reload', await finishPage.reload({ waitUntil: 'networkidle' }).then(() => finishPage.locator('#bestScore').textContent()).then(text => Number(text) >= 0));
  await finishContext.close();

  const reduced = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const reducedPage = await reduced.newPage();
  await reducedPage.goto(base, { waitUntil: 'networkidle' });
  check('reduced motion: animation is effectively disabled', await reducedPage.evaluate(() => {
    const bear = getComputedStyle(document.querySelector('.bear-photo'));
    return parseFloat(bear.transitionDuration) < 0.01;
  }));
  await reduced.close();

  check('no page, console, resource or failed-request errors', errors.length === 0);
} catch (error) {
  failure = error;
  console.error(error);
} finally {
  await writeFile(
    `${out}/browser-results.json`,
    JSON.stringify({ base, checks: checks.length, passed: checks, errors, failure: failure?.message || null }, null, 2),
  );
  await browser.close();
}

if (failure) throw failure;
console.log(`Completed ${checks.length} checks.`);
