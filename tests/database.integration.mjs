// PostgreSQL WASM checks SQL syntax, transactions and RLS locally.
// Does not emulate Supabase Auth/HTTP or prove concurrent Postgres connections.
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const db = new PGlite();
const userA = '11111111-1111-4111-8111-111111111111';
const userB = '22222222-2222-4222-8222-222222222222';
const product = '33333333-3333-4333-8333-333333333333';
const movement = '44444444-4444-4444-8444-444444444444';
const rejected = '55555555-5555-4555-8555-555555555555';
try {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    insert into auth.users values ('${userA}'), ('${userB}');
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
  `);
  const schema = await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
  await db.exec(schema);
  await db.exec(schema);
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userA}', false);`);
  let result = await db.query(`select * from public.create_product($1, 'Café — exemplo', 'Alimentos', 1290, 10)`, [product]);
  assert.equal(result.rows[0].quantity, 10);
  await db.query(`select * from public.create_product($1, 'Café — exemplo', 'Alimentos', 1290, 10)`, [product]);
  assert.equal((await db.query('select * from public.products')).rows.length, 1);
  result = await db.query(`select * from public.register_movement($1, $2, 'saida', 7)`, [movement, product]);
  assert.equal(result.rows[0].balance_after, 3);
  await db.query(`select * from public.register_movement($1, $2, 'saida', 7)`, [movement, product]);
  assert.equal((await db.query('select * from public.stock_movements')).rows.length, 1);
  await assert.rejects(db.query(`select * from public.register_movement($1, $2, 'saida', 4)`, [rejected, product]), /Estoque insuficiente/);
  assert.equal((await db.query('select quantity from public.products')).rows[0].quantity, 3);
  assert.equal((await db.query('select * from public.stock_movements')).rows.length, 1);
  await assert.rejects(db.query(`select * from public.register_movement($1, $2, 'entrada', 0)`, [rejected, product]), /Dados inválidos/);
  await assert.rejects(db.query(`select * from public.register_movement($1, $2, 'entrada', 1000000)`, [rejected, product]), /ultrapassar/);
  await assert.rejects(db.query(`select * from public.create_product($1, ' ', 'Alimentos', -1, 1)`, [rejected]), /Dados inválidos/);
  await assert.rejects(db.exec('update public.products set quantity = 100'), /permission denied/);
  await assert.rejects(db.exec('delete from public.stock_movements'), /permission denied/);
  await db.exec(`select set_config('request.jwt.claim.sub', '${userB}', false);`);
  assert.equal((await db.query('select * from public.products')).rows.length, 0);
  assert.equal((await db.query('select * from public.stock_movements')).rows.length, 0);
  await assert.rejects(db.query(`select * from public.register_movement($1, $2, 'saida', 1)`, [rejected, product]), /Produto não encontrado/);
  await db.exec(`reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);`);
  await assert.rejects(db.query('select * from public.products'), /permission denied/);
  await assert.rejects(db.query(`select * from public.create_product($1, 'Exemplo', 'Exemplo', 100, 1)`, [rejected]), /permission denied/);
  console.log('PASS: PostgreSQL local — esquema reaplicável, cadastro, movimentação atômica, idempotência, limites, rollback, RLS entre usuários e bloqueio de escrita direta/anon.');
} finally { await db.close(); }
