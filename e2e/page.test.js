'use strict';

// Open the built site in a real browser, so that an update of a library that breaks the page fails here.
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const site = path.join(__dirname, '..', '_site');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png' };

let server;
let origin;
let browser;
let page;
let problems;

before(async () => {
  server = http.createServer((request, response) => {
    const name = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = path.join(site, name === '/' ? 'index.html' : name);
    fs.readFile(file, (error, body) => {
      response.writeHead(error ? 404 : 200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
      response.end(body);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

beforeEach(async () => {
  page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(10_000);
  problems = [];
  // Web fonts come from another server, whose failures say nothing about this site.
  await page.route((url) => url.origin !== origin, (route) => route.fulfill({ contentType: 'text/css', body: '' }));
  page.on('response', (response) => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`));
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto(origin);
});
afterEach(async () => {
  await page.close();
  assert.deepEqual(problems, [], 'the page must load every file and raise no error');
});

const button = (name) => page.getByRole('button', { name, exact: true });
const cards = () => page.locator('.trumpcards_field img');
const waitForCards = async (count) => {
  await page.waitForFunction((n) => {
    const images = [...document.querySelectorAll('.trumpcards_field img')];
    return images.length === n && images.every((image) => image.complete && image.naturalWidth > 0);
  }, count);
};
/** Deals these values to the player and the dealer in place of the shuffled hands. */
const deal = (player, dealer) => page.evaluate((hands) => {
  for (const [name, values] of Object.entries(hands)) {
    const owner = blackJack[name];
    owner.setCards(values.map((value) => {
      const card = new Card();
      card.setType(1);
      card.setValue(value);
      return card;
    }));
    owner.setCardsCnt(values.length);
  }
  setUi();
}, { player, dealer });
const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const openSettings = async () => {
  await button('設定').click();
  await button('適用').waitFor({ state: 'visible' });
};
const chooseTheme = async (name) => {
  await openSettings();
  await page.locator('#theme').getByText(name, { exact: true }).click();
  await button('適用').click();
  await button('適用').waitFor({ state: 'hidden' });
};

test('the first deal shows two cards each and hides one of the dealer', async () => {
  await waitForCards(4);
  assert.equal(await page.locator('.trumpcards_field img[src$="z01.png"]').count(), 1);
});

test('hit adds a card to the player', async () => {
  await deal([2, 3], [10, 7]);
  await button('ヒット').click();
  await waitForCards(5);
});

for (const [player, dealer, message] of [
  [[10, 10], [10, 9], 'あなたの勝ちです。'],
  [[10, 9], [10, 9], '引き分けです。'],
  [[10, 8], [10, 9], 'あなたの負けです。'],
]) {
  test(`stand with ${player} against ${dealer} says ${message}`, async () => {
    await deal(player, dealer);
    const dialog = page.waitForEvent('dialog').then(async (shown) => {
      const text = shown.message();
      await shown.accept();
      return text;
    });
    await button('スタンド').click();
    assert.equal(await dialog, message);
    await waitForCards(4);
    assert.equal(await page.locator('.trumpcards_field img[src$="z01.png"]').count(), 0);
    await button('リセット').click();
    await waitForCards(4);
    assert.equal(await page.locator('.trumpcards_field img[src$="z01.png"]').count(), 1);
  });
}

test('cards sit side by side, and fit a phone', async () => {
  await deal([2, 3], [10, 7]);
  await waitForCards(4);
  const box = async (index) => cards().nth(index).boundingBox();
  await page.setViewportSize({ width: 1280, height: 900 });
  assert.equal(Math.round((await box(0)).width), 200);
  assert.equal(Math.round((await box(0)).height), 300);
  await page.setViewportSize({ width: 390, height: 780 });
  const [first, second] = [await box(0), await box(1)];
  assert.equal(first.y, second.y);
  assert.ok(first.x + first.width <= second.x, 'cards must not overlap');
  assert.ok(second.x + second.width <= 390, 'cards must stay on the screen');
});

test('a theme changes the page', async () => {
  const dark = await background();
  await chooseTheme('Flatly');
  await page.waitForFunction((old) => getComputedStyle(document.body).backgroundColor !== old, dark);
});

test('every theme in the menu loads its own style', async () => {
  const names = await page.locator('#theme input').evaluateAll((inputs) => inputs.map((input) => input.value));
  assert.ok(names.length >= 17);
  for (const name of names) {
    await chooseTheme(name);
    await page.waitForFunction((theme) => {
      const sheets = [...document.styleSheets].filter((sheet) => /\/theme\//.test(sheet.href || ''));
      return sheets.length === 1 && sheets[0].href.toLowerCase().includes(`/${theme.toLowerCase()}/`) && sheets[0].cssRules.length > 0;
    }, name);
  }
});

test('a theme survives a reload', async () => {
  await chooseTheme('Flatly');
  await page.waitForFunction(() => [...document.styleSheets].some((sheet) => /\/flatly\//i.test(sheet.href || '')));
  const light = await background();
  await page.reload();
  await waitForCards(4);
  await page.waitForFunction((color) => getComputedStyle(document.body).backgroundColor === color, light);
  await openSettings();
  assert.equal(await page.locator('#theme input:checked').inputValue(), 'Flatly');
});

// Bootswatch 5 renamed these themes, and a browser may still hold an old name or a broken value.
for (const [saved, shown] of [['Paper', 'Materia'], ['Readable', 'Litera'], ['NoSuchTheme', 'Darkly']]) {
  test(`the saved theme ${saved} opens as ${shown}`, async () => {
    await page.evaluate((theme) => localStorage.setItem('blackJack', JSON.stringify({ theme })), saved);
    await page.reload();
    await waitForCards(4);
    await openSettings();
    assert.equal(await page.locator('#theme input:checked').inputValue(), shown);
    assert.equal(await page.evaluate((theme) => [...document.styleSheets].filter((sheet) => (sheet.href || '').includes(`/theme/${theme}/`)).length, shown.toLowerCase()), 1);
  });
}

test('the default button and apply bring back Darkly', async () => {
  const dark = await background();
  await chooseTheme('Flatly');
  await page.waitForFunction((old) => getComputedStyle(document.body).backgroundColor !== old, dark);
  await openSettings();
  await button('デフォルト設定').click();
  await button('適用').click();
  await page.waitForFunction((color) => getComputedStyle(document.body).backgroundColor === color, dark);
});

test('the settings do not announce the result again', async () => {
  await deal([10, 10], [10, 9]);
  const messages = [];
  page.on('dialog', async (dialog) => { messages.push(dialog.message()); await dialog.accept(); });
  await button('スタンド').click();
  await waitForCards(4);
  await chooseTheme('Flatly');
  await openSettings();
  await button('キャンセル').click();
  await button('適用').waitFor({ state: 'hidden' });
  assert.deepEqual(messages, ['あなたの勝ちです。']);
});

test('cancel keeps the theme', async () => {
  const before = await background();
  await openSettings();
  await page.locator('#theme').getByText('Flatly', { exact: true }).click();
  await button('キャンセル').click();
  await button('適用').waitFor({ state: 'hidden' });
  assert.equal(await background(), before);
  await openSettings();
  assert.equal(await page.locator('#theme input:checked').inputValue(), 'Darkly');
});
