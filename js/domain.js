export const LOW_STOCK_LIMIT = 5;
export const MAX_QUANTITY = 1000000;
export const MAX_PRICE_CENTS = 99999999;

export function integer(value, minimum = 0) {
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) throw new Error('A quantidade deve ser um número inteiro válido.');
  const result = Number(text);
  if (!Number.isSafeInteger(result) || result < minimum || result > MAX_QUANTITY) {
    throw new Error(`A quantidade deve estar entre ${minimum} e 1.000.000.`);
  }
  return result;
}

export function priceToCents(value) {
  const text = String(value).trim();
  if (!/^\d{1,6}([,.]\d{1,2})?$/.test(text)) {
    throw new Error('Informe um preço entre R$ 0,00 e R$ 999.999,99, com até duas casas decimais, sem separador de milhar.');
  }
  const [whole, fraction = ''] = text.replace(',', '.').split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

function requiredText(value, label, max) {
  const result = String(value ?? '').trim();
  if (!result || result.length > max) throw new Error(`${label} é obrigatório e deve ter até ${max} caracteres.`);
  return result;
}

export function validateProduct(input) {
  return {
    name: requiredText(input.name, 'O nome', 100),
    category: requiredText(input.category, 'A categoria', 60),
    price_cents: priceToCents(input.price),
    quantity: integer(input.quantity),
  };
}

export function validateMovement(input) {
  if (!input.productId) throw new Error('Selecione um produto.');
  if (!['entrada', 'saida'].includes(input.type)) throw new Error('Selecione entrada ou saída.');
  return { product_id: input.productId, type: input.type, quantity: integer(input.quantity, 1) };
}

export function nextQuantity(current, type, quantity) {
  integer(current);
  integer(quantity, 1);
  if (!['entrada', 'saida'].includes(type)) throw new Error('Tipo de movimentação inválido.');
  const next = type === 'entrada' ? current + quantity : current - quantity;
  if (next < 0) throw new Error(`Estoque insuficiente. Disponível: ${current} unidade(s).`);
  if (next > MAX_QUANTITY) throw new Error('O saldo não pode ultrapassar 1.000.000 de unidades.');
  return next;
}

export function normalizeSearch(text) {
  return String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
}

export function searchProducts(products, query) {
  const term = normalizeSearch(query);
  return products.filter(product => normalizeSearch(product.name).includes(term));
}

export function stockStatus(quantity) {
  if (quantity === 0) return { label: 'Sem estoque', className: 'zero' };
  if (quantity <= LOW_STOCK_LIMIT) return { label: 'Estoque baixo', className: 'low' };
  return { label: 'Em estoque', className: '' };
}
