import { cp, mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const output = new URL('../dist/', import.meta.url);
const config = await readFile(new URL('config.js', root), 'utf8');
if (/sb_secret_|service_role|eyJ[A-Za-z0-9_-]+\./.test(config.replace(/^\/\/.*$/gm, ''))) {
  throw new Error('Configuração rejeitada: use somente uma chave sb_publishable_, nunca um segredo ou JWT.');
}
await mkdir(output, { recursive: true });
for (const path of ['index.html', 'config.js', 'assets', 'css', 'js']) {
  await cp(new URL(path, root), new URL(path, output), { recursive: true });
}
console.log(`Arquivos públicos preparados em ${fileURLToPath(output)}`);
