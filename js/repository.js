import { createLocalRepository } from './store.js';

function databaseError(error) {
  const message = error?.message || '';
  if (/Estoque insuficiente|saldo não pode|Produto não encontrado|Dados inválidos|Identificador já utilizado/.test(message)) return new Error(message);
  if (/anonymous.*(disabled|not enabled)/i.test(message)) return new Error('Ative o acesso anônimo em Authentication no Supabase. Consulte o README.');
  if (/fetch|network|timeout/i.test(message)) return new Error('Não foi possível confirmar a operação com o Supabase. Verifique a conexão e tente novamente sem alterar os campos; a mesma solicitação não será duplicada.');
  return new Error('Não foi possível acessar o Supabase. Verifique URL, chave pública, sessão anônima e script SQL conforme o README.');
}

export async function createRepository(config) {
  const url = String(config?.supabaseUrl || '').trim();
  const key = String(config?.supabasePublishableKey || '').trim();
  if (!url && !key) {
    return createLocalRepository(window.localStorage, async operation => {
      if (!navigator.locks) throw new Error('Abra por localhost ou HTTPS em um navegador atualizado para salvar com segurança.');
      return navigator.locks.request('estoque-facil-write', operation);
    });
  }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error('Configuração incompleta ou inválida. Use a URL HTTPS do projeto e a chave sb_publishable_ em config.js. Nunca use chaves secretas.');
  }
  let createClient;
  try { ({ createClient } = await import('https://esm.sh/@supabase/supabase-js@2.49.1')); }
  catch { throw new Error('Não foi possível carregar a conexão com o Supabase. Verifique a internet e recarregue a página.'); }
  const client = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  async function result(query) {
    try {
      const { data, error } = await query;
      if (error) throw error;
      return data;
    } catch (error) { throw databaseError(error); }
  }
  return {
    mode: 'online',
    async init() {
      const { data, error } = await client.auth.getSession();
      if (error) throw databaseError(error);
      if (!data.session) await result(client.auth.signInAnonymously());
    },
    async listProducts() {
      // Fetch every page; Supabase normally limits each response to 1,000 rows.
      const products = [];
      for (let offset = 0; ; offset += 500) {
        const page = await result(client.from('products').select('id,name,category,price_cents,quantity,created_at').order('id').range(offset, offset + 499));
        products.push(...page);
        if (page.length < 500) break;
      }
      return products.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    },
    async listMovements() {
      return result(client.from('stock_movements').select('id,product_id,type,quantity,balance_after,created_at').order('created_at', { ascending: false }).order('id').limit(20));
    },
    async createProduct(product, id) {
      return result(client.rpc('create_product', { p_id: id, p_name: product.name, p_category: product.category, p_price_cents: product.price_cents, p_quantity: product.quantity }));
    },
    async registerMovement(movement, id) {
      return result(client.rpc('register_movement', { p_id: id, p_product_id: movement.product_id, p_type: movement.type, p_quantity: movement.quantity }));
    },
  };
}
