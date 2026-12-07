import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProduct, validateMovement, priceToCents, nextQuantity, searchProducts, stockStatus } from '../js/domain.js';

const example = { name: ' Caderno — exemplo ', category: ' Papelaria ', price: '12,90', quantity: '10' };
test('cadastro remove espaços e preserva centavos sem ponto flutuante', () => {
  assert.deepEqual(validateProduct(example), { name: 'Caderno — exemplo', category: 'Papelaria', price_cents: 1290, quantity: 10 });
  assert.equal(priceToCents('0,29'), 29);
  assert.equal(priceToCents('999999.99'), 99999999);
  assert.equal(priceToCents('0'), 0);
});
test('campos obrigatórios, limites e valores inválidos são rejeitados', () => {
  for (const field of ['name', 'category', 'price', 'quantity']) assert.throws(() => validateProduct({ ...example, [field]: ' ' }));
  for (const price of ['-1', 'abc', '1.234,56', '12,345', 'Infinity', '1e3', '1000000']) assert.throws(() => priceToCents(price));
  for (const quantity of ['-1', '2.5', '2,5', '1e3', 'Infinity', '1000001']) assert.throws(() => validateProduct({ ...example, quantity }));
  assert.throws(() => validateProduct({ ...example, name: 'a'.repeat(101) }));
});
test('movimentação exige produto, tipo válido e quantidade positiva inteira', () => {
  for (const input of [{}, { productId: 'x', type: 'outro', quantity: '1' }, { productId: 'x', type: 'saida', quantity: '0' }, { productId: 'x', type: 'entrada', quantity: '1.5' }]) assert.throws(() => validateMovement(input));
  assert.equal(validateMovement({ productId: 'x', type: 'entrada', quantity: '2' }).quantity, 2);
});
test('entrada e saída calculam saldo e impedem estoque negativo e excesso', () => {
  assert.equal(nextQuantity(10, 'entrada', 5), 15);
  assert.equal(nextQuantity(15, 'saida', 11), 4);
  assert.equal(nextQuantity(4, 'saida', 4), 0);
  assert.throws(() => nextQuantity(4, 'saida', 5), /insuficiente/);
  assert.throws(() => nextQuantity(1000000, 'entrada', 1), /ultrapassar/);
});
test('pesquisa ignora acentos e caixa; limites do estoque baixo incluem zero', () => {
  const products = [{ name: 'Café — exemplo' }, { name: 'Caderno — exemplo' }];
  assert.equal(searchProducts(products, ' CAFE ').length, 1);
  assert.equal(searchProducts(products, 'inexistente').length, 0);
  assert.equal(searchProducts(products, '').length, 2);
  assert.equal(stockStatus(0).label, 'Sem estoque');
  assert.equal(stockStatus(5).label, 'Estoque baixo');
  assert.equal(stockStatus(6).label, 'Em estoque');
});
