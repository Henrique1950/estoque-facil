import { MAX_PRICE_CENTS, integer, nextQuantity } from './domain.js';

export const STORAGE_KEY = 'estoque-facil:v1';

// One document + a browser-wide lock: balance and movement commit together.
export function createLocalRepository(storage, withLock) {
  function read() {
    let raw;
    try { raw = storage.getItem(STORAGE_KEY); }
    catch { throw new Error('O navegador bloqueou o armazenamento local. Permita o armazenamento para usar o sistema.'); }
    if (raw === null) return { version: 1, products: [], movements: [] };
    try {
      const data = JSON.parse(raw);
      if (data.version !== 1 || !Array.isArray(data.products) || !Array.isArray(data.movements)) throw new Error();
      const ids = new Set();
      for (const p of data.products) {
        if (!p.id || ids.has(p.id) || typeof p.name !== 'string' || !p.name.trim() || p.name.length > 100 || typeof p.category !== 'string' || !p.category.trim() || p.category.length > 60 || !Number.isInteger(p.price_cents) || p.price_cents < 0 || p.price_cents > MAX_PRICE_CENTS || !Number.isInteger(p.quantity)) throw new Error();
        integer(p.quantity);
        ids.add(p.id);
      }
      const movementIds = new Set();
      for (const m of data.movements) {
        if (!m.id || movementIds.has(m.id) || !ids.has(m.product_id) || !['entrada', 'saida'].includes(m.type) || !Number.isInteger(m.quantity) || !Number.isInteger(m.balance_after) || !Number.isFinite(Date.parse(m.created_at))) throw new Error();
        integer(m.quantity, 1);
        integer(m.balance_after);
        movementIds.add(m.id);
      }
      return data;
    } catch { throw new Error('Os dados locais estão inválidos. Eles foram preservados. Consulte a seção de recuperação no README antes de continuar.'); }
  }

  async function write(operation) {
    return withLock(async () => {
      const data = read();
      const result = operation(data);
      try { storage.setItem(STORAGE_KEY, JSON.stringify(data)); }
      catch { throw new Error('Não foi possível salvar no navegador. Verifique o espaço e a permissão de armazenamento.'); }
      return result;
    });
  }

  return {
    mode: 'local',
    async init() { read(); },
    async listProducts() { return read().products.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')); },
    async listMovements() { return read().movements.slice(-20).reverse(); },
    async createProduct(product, id) {
      return write(data => {
        const previous = data.products.find(p => p.id === id);
        if (previous) return previous;
        const record = { ...product, id, created_at: new Date().toISOString() };
        data.products.push(record);
        return record;
      });
    },
    async registerMovement(movement, id) {
      return write(data => {
        const previous = data.movements.find(m => m.id === id);
        if (previous) return previous;
        const product = data.products.find(p => p.id === movement.product_id);
        if (!product) throw new Error('Produto não encontrado. Atualize a página.');
        const quantity = nextQuantity(product.quantity, movement.type, movement.quantity);
        const record = { ...movement, id, balance_after: quantity, created_at: new Date().toISOString() };
        product.quantity = quantity;
        data.movements.push(record);
        return record;
      });
    },
  };
}
