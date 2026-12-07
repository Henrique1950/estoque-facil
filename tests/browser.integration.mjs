// Uses an installed Chrome/Edge. Test data only lives in isolated browser contexts.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { once } from 'node:events';

const executablePath = process.env.BROWSER_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(existsSync);
if (!executablePath) throw new Error('Instale Chrome/Edge ou informe BROWSER_PATH com o caminho do navegador.');
const port = 3100;
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['scripts/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let browser;
try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw new Error('Servidor não iniciou.'); }), new Promise((_, reject) => { const t = setTimeout(() => reject(new Error('Tempo esgotado ao iniciar o servidor.')), 15000); t.unref(); })]);
  browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1050 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  await page.locator('#product-fields').waitFor({ state: 'attached' });
  await page.waitForFunction(() => document.getElementById('stat-products').textContent === '0');
  assert.equal(await page.locator('#empty-products').isVisible(), true);
  assert.equal(await page.locator('.nav-link').count(), 3);
  await mkdir('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/painel-desktop.png', fullPage: true });

  await page.locator('.nav-link[href="#cadastro"]').click();
  await page.locator('#product-form button[type=submit]').click();
  assert.equal(await page.locator('#product-name').evaluate(el => el.validity.valueMissing), true);
  await page.locator('#product-name').fill('Café — exemplo');
  await page.locator('#product-category').fill('Alimentos');
  await page.locator('#product-price').fill('-1');
  await page.locator('#product-quantity').fill('10');
  await page.locator('#product-form button[type=submit]').click();
  await page.waitForFunction(() => document.getElementById('feedback').classList.contains('error'));
  await page.locator('#product-price').fill('12,90');
  await page.locator('#product-form button[type=submit]').click();
  await page.waitForFunction(() => document.getElementById('feedback').textContent.includes('cadastrado com sucesso'));
  await page.locator('.nav-link[href="#estoque"]').click();
  assert.equal(await page.locator('#stat-products').textContent(), '1');
  assert.match(await page.locator('#products-body').textContent(), /12,90/);
  await page.locator('#search').fill('CAFE');
  assert.equal(await page.locator('#products-body tr').count(), 1);
  await page.locator('#search').fill('inexistente');
  assert.equal(await page.locator('#empty-search').isVisible(), true);
  await page.locator('#clear-search').click();

  await page.locator('.nav-link[href="#movimentacoes"]').click();
  const productId = await page.locator('#movement-product option').nth(1).getAttribute('value');
  async function move(type, quantity, success = true) {
    await page.locator('#movement-product').selectOption(productId);
    await page.locator(`input[name=type][value=${type}]`).check();
    await page.locator('#movement-quantity').fill(String(quantity));
    const previousCount = await page.locator('#movements-body tr').count();
    await page.locator('#movement-form button[type=submit]').click();
    if (success) await page.waitForFunction(count => document.querySelectorAll('#movements-body tr').length === count + 1, previousCount);
    else await page.waitForFunction(() => document.getElementById('feedback').textContent.includes('Estoque insuficiente'));
  }
  await move('entrada', 5);
  assert.equal(await page.locator('#stat-units').textContent(), '15');
  await move('saida', 11);
  assert.equal(await page.locator('#stat-low').textContent(), '1');
  assert.equal(await page.locator('#stat-units').textContent(), '4');
  await move('saida', 5, false);
  assert.equal(await page.locator('#stat-units').textContent(), '4');
  assert.equal(await page.locator('#movements-body tr').count(), 2);
  await page.reload();
  await page.waitForFunction(() => document.getElementById('stat-units').textContent === '4');
  assert.equal(await page.locator('#movements-body tr').count(), 2);

  // Two tabs race for a balance of four. Exactly one withdrawal of three succeeds.
  const tab2 = await context.newPage();
  await tab2.goto(`${origin}/#movimentacoes`);
  await tab2.waitForFunction(() => !document.getElementById('movement-fields').disabled);
  const race = async tab => tab.evaluate(async id => {
    const { createRepository } = await import('/js/repository.js');
    const repo = await createRepository(window.ESTOQUE_CONFIG);
    try { await repo.registerMovement({ product_id: id, type: 'saida', quantity: 3 }, crypto.randomUUID()); return true; }
    catch { return false; }
  }, productId);
  assert.equal((await Promise.all([race(page), race(tab2)])).filter(Boolean).length, 1);
  await tab2.close();
  await page.reload();
  await page.waitForFunction(() => document.getElementById('stat-units').textContent === '1');
  await move('saida', 1);
  assert.equal(await page.locator('#stat-units').textContent(), '0');
  await page.locator('.nav-link[href="#estoque"]').click();
  assert.match(await page.locator('#products-body').textContent(), /Sem estoque/);
  await page.screenshot({ path: 'test-results/painel-com-exemplo.png', fullPage: true });

  // User-entered markup remains text.
  await page.locator('.nav-link[href="#cadastro"]').click();
  await page.locator('#product-name').fill('<img src=x onerror=alert(1)> — exemplo');
  await page.locator('#product-category').fill('Exemplo');
  await page.locator('#product-price').fill('0');
  await page.locator('#product-quantity').fill('0');
  await page.locator('#product-form button[type=submit]').click();
  await page.waitForFunction(() => document.getElementById('stat-products').textContent === '2');
  assert.equal(await page.locator('#products-body img').count(), 0);

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const screen of ['estoque', 'cadastro', 'movimentacoes']) {
      await page.locator(`.nav-link[href="#${screen}"]`).click();
      assert.equal(await page.locator(`#screen-${screen}`).isVisible(), true);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Overflow em ${width}px: ${screen}`);
      if (width === 390) await page.screenshot({ path: `test-results/${screen}-mobile.png`, fullPage: true });
    }
  }
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => document.activeElement !== document.body));
  assert.deepEqual(errors, []);

  const invalid = await browser.newContext();
  await invalid.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: "window.ESTOQUE_CONFIG={supabaseUrl:'https://invalid.supabase.co',supabasePublishableKey:''};" }));
  const invalidPage = await invalid.newPage();
  await invalidPage.goto(origin);
  await invalidPage.locator('#load-error').waitFor({ state: 'visible' });
  assert.equal(await invalidPage.locator('#product-name').isDisabled(), true);
  assert.equal(await invalidPage.locator('#product-form button[type=submit]').isDisabled(), true);
  assert.equal(await invalidPage.evaluate(() => localStorage.getItem('estoque-facil:v1')), null);
  console.log('PASS: navegador — cadastro, validação, entrada/saída, bloqueio, pesquisa, persistência, duas abas, texto seguro, 3 telas em 320/390/1440px e configuração inválida.');
} finally {
  await browser?.close();
  server.kill();
}
