import { LOW_STOCK_LIMIT, searchProducts, stockStatus, validateProduct, validateMovement } from './domain.js';
import { createRepository } from './repository.js';
import { STORAGE_KEY } from './store.js';

const $ = id => document.getElementById(id);
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const number = new Intl.NumberFormat('pt-BR');
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const titles = { estoque: 'Painel de estoque', cadastro: 'Cadastro de produtos', movimentacoes: 'Movimentações' };
let repository;
let products = [];
let movements = [];
let ready = false;
let busy = false;
let refreshing = false;
let initialized = false;
const pending = {};

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function feedback(message, error = false) {
  $('feedback').textContent = message;
  $('feedback').className = `feedback${error ? ' error' : ''}`;
  $('feedback').hidden = false;
  $('feedback').focus();
}

function controls() {
  $('product-fields').disabled = !ready || busy;
  $('movement-fields').disabled = !ready || busy || !products.length;
  $('movement-empty').hidden = !ready || products.length > 0;
}

function route(focus = true) {
  let screen = location.hash.slice(1) || 'estoque';
  if (!titles[screen]) { screen = 'estoque'; history.replaceState(null, '', '#estoque'); }
  for (const name of Object.keys(titles)) {
    $(`screen-${name}`).hidden = name !== screen;
    const link = document.querySelector(`.nav-link[href="#${name}"]`);
    link.classList.toggle('active', name === screen);
    if (name === screen) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  $('breadcrumb-page').textContent = titles[screen];
  document.title = `Estoque Fácil | ${titles[screen]}`;
  $('feedback').hidden = true;
  if (focus) $('main').focus();
}

function renderProducts() {
  const filtered = searchProducts(products, $('search').value);
  $('stat-products').textContent = number.format(products.length);
  $('stat-units').textContent = number.format(products.reduce((sum, p) => sum + p.quantity, 0));
  $('stat-low').textContent = number.format(products.filter(p => p.quantity <= LOW_STOCK_LIMIT).length);
  $('product-count').textContent = number.format(products.length);
  $('result-count').textContent = `${number.format(filtered.length)} de ${number.format(products.length)} produto(s)`;
  $('empty-products').hidden = products.length > 0;
  $('empty-search').hidden = products.length === 0 || filtered.length > 0;
  $('products-table-wrap').hidden = filtered.length === 0;
  const fragment = document.createDocumentFragment();
  for (const product of filtered) {
    const row = element('tr');
    const nameCell = element('td');
    const name = element('div', undefined, 'product-cell');
    const symbol = element('span', undefined, 'product-symbol');
    symbol.append(icon('box'));
    name.append(symbol, element('span', product.name));
    nameCell.append(name);
    const category = element('td');
    category.append(element('span', product.category, 'category-label'));
    const quantity = element('td', number.format(product.quantity), 'quantity-cell');
    quantity.append(element('small', 'un.'));
    const status = stockStatus(product.quantity);
    const situation = element('td');
    situation.append(element('span', status.label, `badge ${status.className}`));
    row.append(nameCell, category, element('td', money.format(product.price_cents / 100)), quantity, situation);
    fragment.append(row);
  }
  $('products-body').replaceChildren(fragment);
}

function renderMovements() {
  const selected = $('movement-product').value;
  $('movement-product').replaceChildren(new Option('Selecione um produto', ''));
  for (const product of products) $('movement-product').add(new Option(`${product.name} — ${product.category} (${number.format(product.quantity)} un.)`, product.id));
  if (products.some(p => p.id === selected)) $('movement-product').value = selected;
  renderBalance();
  const names = new Map(products.map(p => [p.id, p.name]));
  $('empty-movements').hidden = movements.length > 0;
  $('movements-table-wrap').hidden = movements.length === 0;
  const fragment = document.createDocumentFragment();
  for (const movement of movements) {
    const row = element('tr');
    const type = element('td');
    type.append(element('span', movement.type === 'entrada' ? 'Entrada' : 'Saída', `badge ${movement.type === 'saida' ? 'out' : ''}`));
    row.append(element('td', names.get(movement.product_id) || 'Produto indisponível'), type, element('td', `${movement.type === 'entrada' ? '+' : '−'}${number.format(movement.quantity)}`), element('td', `${number.format(movement.balance_after)} un.`), element('td', date.format(new Date(movement.created_at))));
    fragment.append(row);
  }
  $('movements-body').replaceChildren(fragment);
}

function renderBalance() {
  const product = products.find(p => p.id === $('movement-product').value);
  $('current-balance').textContent = product ? `Saldo disponível: ${number.format(product.quantity)} unidade(s).` : 'Selecione um produto para consultar o saldo.';
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const data = await Promise.all([repository.listProducts(), repository.listMovements()]);
    [products, movements] = data;
    ready = true;
    renderProducts();
    renderMovements();
    $('load-error').hidden = true;
  } catch (error) {
    ready = false;
    $('load-error-text').textContent = `${error.message} A lista pode estar desatualizada; os formulários estão bloqueados até a reconexão.`;
    $('load-error').hidden = false;
  } finally {
    refreshing = false;
    $('loading').hidden = true;
    controls();
  }
}

function operationId(kind, payload) {
  const signature = JSON.stringify(payload);
  if (pending[kind]?.signature !== signature) pending[kind] = { signature, id: crypto.randomUUID() };
  return pending[kind].id;
}

async function submit(event, kind) {
  event.preventDefault();
  if (busy || !ready || refreshing) return;
  const form = event.currentTarget;
  const input = Object.fromEntries(new FormData(form));
  const buttonLabel = form.querySelector('button[type="submit"] span');
  const originalLabel = buttonLabel.textContent;
  try {
    const payload = kind === 'product' ? validateProduct(input) : validateMovement(input);
    busy = true;
    controls();
    buttonLabel.textContent = 'Salvando…';
    const id = operationId(kind, payload);
    if (kind === 'product') await repository.createProduct(payload, id);
    else await repository.registerMovement(payload, id);
    delete pending[kind];
    form.reset();
    await refresh();
    feedback(kind === 'product' ? 'Produto cadastrado com sucesso. Consulte o saldo no painel de estoque.' : 'Movimentação registrada com sucesso. O saldo do produto foi atualizado.');
  } catch (error) {
    if (busy) await refresh();
    feedback(error.message, true);
  } finally {
    busy = false;
    buttonLabel.textContent = originalLabel;
    controls();
  }
}

async function start() {
  $('retry-load').disabled = true;
  try {
    repository ??= await createRepository(window.ESTOQUE_CONFIG);
    if (!initialized) { await repository.init(); initialized = true; }
    const online = repository.mode === 'online';
    $('storage-pill').textContent = online ? 'Supabase · online' : 'Armazenamento local';
    $('storage-pill').classList.toggle('online', online);
    $('storage-description').textContent = online
      ? 'Dados salvos no Supabase, vinculados à sessão deste navegador. Mantenha os dados do navegador para preservar o acesso.'
      : 'Modo local: dados salvos somente neste navegador. Para salvar online, configure o Supabase seguindo o README.';
    await refresh();
  } catch (error) {
    ready = false;
    $('storage-pill').textContent = 'Conexão indisponível';
    $('storage-description').textContent = 'O armazenamento não pôde ser iniciado. Verifique a configuração e tente novamente.';
    $('load-error-text').textContent = error.message;
    $('load-error').hidden = false;
    $('loading').hidden = true;
    controls();
  } finally { $('retry-load').disabled = false; }
}

$('product-form').addEventListener('submit', event => submit(event, 'product'));
$('movement-form').addEventListener('submit', event => submit(event, 'movement'));
$('search').addEventListener('input', () => { if (ready) renderProducts(); });
$('clear-search').addEventListener('click', () => { $('search').value = ''; renderProducts(); $('search').focus(); });
$('movement-product').addEventListener('change', renderBalance);
$('retry-load').addEventListener('click', start);
window.addEventListener('hashchange', () => route());
window.addEventListener('storage', event => { if (event.key === STORAGE_KEY && initialized && !busy) refresh(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && initialized && !busy) refresh(); });
route(false);
start();
