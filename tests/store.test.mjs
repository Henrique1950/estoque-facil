import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalRepository, STORAGE_KEY } from '../js/store.js';

function setup() {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  let queue = Promise.resolve();
  const lock = callback => { const next = queue.then(callback); queue = next.catch(() => {}); return next; };
  return { storage, lock, repo: createLocalRepository(storage, lock) };
}
const product = { name: 'Produto de teste — exemplo', category: 'Exemplo', price_cents: 1290, quantity: 10 };
test('inicia vazio e persiste produto e movimentações após reabrir', async () => {
  const { storage, lock, repo } = setup();
  assert.deepEqual(await repo.listProducts(), []);
  await repo.createProduct(product, 'p1');
  await repo.registerMovement({ product_id: 'p1', type: 'entrada', quantity: 5 }, 'm1');
  await repo.registerMovement({ product_id: 'p1', type: 'saida', quantity: 11 }, 'm2');
  const reopened = createLocalRepository(storage, lock);
  assert.equal((await reopened.listProducts())[0].quantity, 4);
  assert.equal((await reopened.listMovements()).length, 2);
});
test('saída recusada não modifica saldo nem histórico', async () => {
  const { repo } = setup();
  await repo.createProduct(product, 'p1');
  await assert.rejects(repo.registerMovement({ product_id: 'p1', type: 'saida', quantity: 11 }, 'm1'), /insuficiente/);
  assert.equal((await repo.listProducts())[0].quantity, 10);
  assert.equal((await repo.listMovements()).length, 0);
});
test('solicitações simultâneas e repetidas não duplicam nem tornam saldo negativo', async () => {
  const { repo } = setup();
  await repo.createProduct(product, 'p1');
  await repo.createProduct(product, 'p1');
  assert.equal((await repo.listProducts()).length, 1);
  const movement = { product_id: 'p1', type: 'saida', quantity: 7 };
  const results = await Promise.allSettled([repo.registerMovement(movement, 'm1'), repo.registerMovement(movement, 'm2')]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  await repo.registerMovement(movement, 'm1');
  assert.equal((await repo.listProducts())[0].quantity, 3);
  assert.equal((await repo.listMovements()).length, 1);
});
test('falha ao salvar mantém o documento anterior intacto', async () => {
  const { storage, repo } = setup();
  await repo.createProduct(product, 'p1');
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  await assert.rejects(repo.registerMovement({ product_id: 'p1', type: 'entrada', quantity: 1 }, 'm1'), /salvar/);
  assert.equal((await repo.listProducts())[0].quantity, 10);
  assert.equal((await repo.listMovements()).length, 0);
});
test('dados corrompidos são preservados e informados', async () => {
  const { storage, repo } = setup();
  storage.setItem(STORAGE_KEY, '{inválido');
  await assert.rejects(repo.init(), /preservados/);
  assert.equal(storage.getItem(STORAGE_KEY), '{inválido');
});
