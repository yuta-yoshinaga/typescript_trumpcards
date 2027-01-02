'use strict';

// Open the built site in a real browser, so that an update of a library or of the Go screen that breaks the page fails here.
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const site = path.join(__dirname, '..', '_site');
// GitHub Pages serves the site from a folder, so a path that starts at the root fails there.
const base = '/typescript_trumpcards/';
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };

let server;
let origin;
let browser;
let page;
let problems;

before(async () => {
  server = http.createServer((request, response) => {
    const name = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = path.join(site, name === base ? 'index.html' : name.slice(base.length));
    fs.readFile(name.startsWith(base) ? file : '', (error, body) => {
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
  page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(5_000);
  problems = [];
  // Web fonts come from another server, whose failures say nothing about this site.
  await page.route((url) => /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname), (route) => route.fulfill({ contentType: 'text/css', body: '' }));
  page.on('request', (request) => {
    const { protocol, hostname, origin: from } = new URL(request.url());
    if (/^http/.test(protocol) && from !== origin && !hostname.startsWith('fonts.')) problems.push(`request to ${request.url()}`);
  });
  page.on('response', (response) => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`));
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
});
afterEach(async () => {
  await page.close();
  assert.deepEqual(problems, [], 'the page must load every file and raise no error');
});

const button = (name) => page.getByRole('button', { name, exact: true });
/** Opens the page with every random number fixed, which fixes the deck, and closes the offer of a tutorial. */
const open = async (random, game = '') => {
  if (random !== undefined) await page.addInitScript((value) => { Math.random = () => value; }, random);
  await page.goto(origin + base + game);
  await button('スキップ').click();
  await button('スキップ').waitFor({ state: 'hidden' });
};
const waitForCards = (names) => page.waitForFunction((expected) => {
  const images = [...document.querySelectorAll('img[src*="images/"]')];
  return images.every((image) => image.complete && image.naturalWidth > 0)
    && JSON.stringify(images.map((image) => image.src.match(/(\w+)\.png$/)[1])) === JSON.stringify(expected);
}, names);

test('a bet deals two cards each, and hides one of the dealer', async () => {
  await open(0);
  await button('ベット').click();
  await waitForCards(['s03', 'z01', 's02', 's04']);
});

test('hit adds a card to the player', async () => {
  await open(0);
  await button('ベット').click();
  await button('ヒット').click();
  await waitForCards(['s03', 'z01', 's02', 's04', 's06']);
});

for (const [random, dealer, player, message, change] of [
  [0.12, ['c04', 'h08', 'd03', 'd11'], ['s09', 'c12'], 'あなたの勝ちです。', '+10'],
  [0.08, ['c12', 'd11'], ['s13', 'h12'], '引き分けです。', '±0'],
  [0, ['s03', 's05', 's06', 's07'], ['s02', 's04'], 'あなたの負けです。', '-10'],
]) {
  test(`stand with ${player} against ${dealer} says ${message}`, async () => {
    await open(random);
    await button('ベット').click();
    await waitForCards([dealer[0], 'z01', ...player]);
    await button('スタンド').click();
    await waitForCards([...dealer, ...player]);
    await page.getByText(message, { exact: true }).first().waitFor();
    assert.ok((await page.getByTestId('round-net-change').textContent()).includes(change));
    await button('次のゲーム').click();
    await button('確認').click();
    await button('ベット').waitFor();
    // The chips carry over to the next round, and the cards are gone.
    await page.getByText(`プレイヤー: ${1000 + Number(change.replace('±', ''))} チップ`).first().waitFor();
    await waitForCards([]);
  });
}

test('two hands and a side bet reach the rules', async () => {
  await open(0);
  await page.getByLabel('ハンド数').selectOption('2');
  await page.getByLabel('PP (ペアベット)').fill('20');
  await button('ベット').click();
  // Two hands of 10 and the side bet of 20 leave 960 of the 1000 chips.
  await page.getByText('プレイヤー: 960 チップ').first().waitFor();
  await waitForCards(['s04', 'z01', 's02', 's05', 's03', 's06']);
});

test('the log of a finished round opens', async () => {
  await open(0);
  await button('ベット').click();
  await button('スタンド').click();
  await button('棋譜を見る').click();
  await page.getByText('スタンド', { exact: false }).first().waitFor();
});

test('the manual opens with its diagram', async () => {
  await open();
  await button('マニュアル').click();
  const manual = page.getByRole('dialog');
  await manual.getByRole('heading').first().waitFor();
  await manual.locator('svg[id^="mermaid"], svg[aria-roledescription]').first().waitFor({ state: 'attached' });
});

test('the language changes and survives a reload', async () => {
  await open();
  await button('Switch to English').click();
  await button('Bet').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  await page.reload();
  await button('Bet').waitFor();
});

test('the sound button mutes, and the choice survives a reload', async () => {
  await open();
  await button('サウンドをオフにする').click();
  await button('サウンドをオンにする').waitFor();
  await page.reload();
  await button('サウンドをオンにする').waitFor();
});

for (const [width, height] of [[1280, 900], [390, 780]]) {
  test(`the table fills a ${width}x${height} screen without scrolling sideways`, async () => {
    await page.setViewportSize({ width, height });
    await open(0);
    await button('ベット').click();
    await waitForCards(['s03', 'z01', 's02', 's04']);
    const main = await page.getByRole('main').boundingBox();
    assert.equal(Math.round(main.y + main.height), height);
    assert.equal(Math.round(main.width), width);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    const { y, height: tall } = await button('スタンド').boundingBox();
    assert.ok(y >= 0 && y + tall <= height, 'the buttons must be on the screen');
  });
}

const gameLink = (name) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const names = ['ブラックジャック', 'スパニッシュ21', 'ダブルエクスポージャー・ブラックジャック'];
const currentGame = () => page.getByRole('navigation').locator('[aria-current="page"]').allTextContents();

test('Spanish 21 pays its bonus for a 21 of five cards', async () => {
  await open(0.185, '#/spanish21');
  await button('ベット').click();
  await waitForCards(['s12', 'z01', 'h04', 'c05']);
  for (let i = 0; i < 3; i++) await button('ヒット').click();
  await waitForCards(['s12', 'z01', 'h04', 'c05', 's01', 'h09', 'd02']);
  await button('スタンド').click();
  assert.match(await page.getByTestId('hand-bonus-0').textContent(), /5-card 21 .*\+5$/);
  assert.match(await page.getByTestId('round-net-change').textContent(), /\+15/);
});

test('Double Exposure shows both cards of the dealer, who wins a tie, also in the next round', async () => {
  await open(0.08, '#/doubleexposure');
  await button('ベット').click();
  await waitForCards(['c12', 'd11', 's13', 'h12']);
  await button('スタンド').click();
  await page.getByText('あなたの負けです。', { exact: true }).first().waitFor();
  assert.match(await page.getByTestId('round-net-change').textContent(), /-10/);
  await button('次のゲーム').click();
  await button('確認').click();
  await button('ベット').click();
  await page.waitForFunction(() => document.querySelectorAll('img[src*="images/"]').length === 4);
  assert.equal(await page.locator('img[src*="z01"]').count(), 0);
});

test('the links change the game, each game keeps its own chips, and the back button returns', async () => {
  await open(0);
  assert.deepEqual(await currentGame(), [names[0]]);
  await button('ベット').click();
  await button('スタンド').click();
  await page.getByText('プレイヤー: 990 チップ').first().waitFor();
  await gameLink(names[1]).click();
  await button('スキップ').click();
  await page.getByText('プレイヤー: 1000 チップ').first().waitFor();
  await page.getByRole('heading', { name: names[1] }).first().waitFor();
  assert.deepEqual(await currentGame(), [names[1]]);
  assert.ok(page.url().endsWith(`${base}#/spanish21`));
  await page.goBack();
  await page.getByText('プレイヤー: 990 チップ').first().waitFor();
  assert.deepEqual(await currentGame(), [names[0]]);
});

test('an unknown address opens Blackjack', async () => {
  await open(0, '#/poker');
  assert.deepEqual(await currentGame(), [names[0]]);
  await button('ベット').click();
  await waitForCards(['s03', 'z01', 's02', 's04']);
});

for (const [game, name, heading] of [['spanish21', names[1], 'スパニッシュ21'], ['doubleexposure', names[2], 'ダブルエクスポージャー']]) {
  test(`${game} has its own log and manual, and fits a phone`, async () => {
    await page.setViewportSize({ width: 390, height: 780 });
    await open(0, `#/${game}`);
    assert.deepEqual(await currentGame(), [name]);
    const nav = await page.getByRole('navigation').boundingBox();
    const link = await gameLink(name).boundingBox();
    assert.ok(link.x >= nav.x - 1 && link.x < nav.x + nav.width / 2, 'the link of the current game must be in sight');
    await button('ベット').click();
    const { y, height } = await button('スタンド').boundingBox();
    assert.ok(y >= 0 && y + height <= 780, 'the buttons must be on the screen');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await button('スタンド').click();
    await button('棋譜を見る').click();
    await page.getByText('スタンド', { exact: false }).first().waitFor();
    await page.keyboard.press('Escape');
    await button('マニュアル').click();
    await page.getByRole('dialog').getByRole('heading', { name: heading }).first().waitFor();
  });
}

const chipsOfWar = (chips) => page.getByText(`チップ: ${chips}`, { exact: true }).first().waitFor();

test('Casino War: a win, the next round with the same bet, and the history of both', async () => {
  await open(0.02, '#/casinowar');
  assert.deepEqual(await currentGame(), ['カジノウォー']);
  await button('ベット').click();
  await waitForCards(['d11', 's03']);
  await page.getByText('プレイヤーの勝ち！', { exact: true }).first().waitFor();
  await chipsOfWar(1100);
  assert.match(await page.getByTestId('net-change').textContent(), /\+100$/);
  assert.equal(await page.getByTestId('cw-history-pip').count(), 1);
  // The reset and the bet follow each other at once here; the page must still see the round end.
  await page.getByTestId('cw-rebet-button').click();
  await chipsOfWar(1200);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="cw-history-pip"]').length === 2);
  await button('次のゲーム').click();
  await waitForCards([]);
  await chipsOfWar(1200);
});

test('Casino War: a tie offers a hint, and a war shows the burnt cards and pays', async () => {
  await open(0.35, '#/casinowar');
  await page.getByText('設定', { exact: true }).first().click();
  await page.getByRole('checkbox').first().check();
  await button('ベット').click();
  await waitForCards(['d01', 's01']);
  assert.match(await page.getByTestId('hint-tooltip').textContent(), /ウォー推奨/);
  await button('ウォー').click();
  await waitForCards(['d01', 's01', 'c10', 'h06', 's02', 'd10', 'c07']);
  await page.getByText('ウォーに勝ちました！', { exact: true }).first().waitFor();
  await chipsOfWar(1100);
  await button('棋譜を見る').click();
  await page.getByText('ウォーベット=100', { exact: false }).first().waitFor();
});

test('Casino War: a surrender costs half of the bet, and a loss all of it', async () => {
  await open(0.35, '#/casinowar');
  await button('ベット').click();
  await button('サレンダー').click();
  await page.getByText('サレンダーしました。', { exact: true }).first().waitFor();
  await chipsOfWar(950);
  await page.evaluate(() => { Math.random = () => 0; });
  await button('次のゲーム').click();
  await button('ベット').click();
  await waitForCards(['s02', 's03']);
  await page.getByText('プレイヤーの負け', { exact: true }).first().waitFor();
  await chipsOfWar(850);
});

test('Casino War has its own manual, and fits a phone', async () => {
  await page.setViewportSize({ width: 390, height: 780 });
  await open(0.35, '#/casinowar');
  await button('ベット').click();
  const { y, height } = await button('サレンダー').boundingBox();
  assert.ok(y >= 0 && y + height <= 780, 'the buttons must be on the screen');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await button('マニュアル').click();
  await page.getByRole('dialog').getByRole('heading', { name: /カジノウォー/ }).first().waitFor();
});
