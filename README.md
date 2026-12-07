# Estoque Fácil

Trabalho escolar: sistema web de controle de estoque para pequenos comércios, desenvolvido com HTML, CSS e JavaScript, com Supabase opcional. A interface usa verde-esmeralda, branco e cinza-claro, com fonte local Inter/Segoe UI/Arial. Não há dados pré-cadastrados.

## Exatamente três funcionalidades

1. **Cadastro:** nome, categoria, preço unitário e quantidade inicial.
2. **Movimentação:** entrada ou saída, atualização do saldo e registro da operação, sem estoque negativo.
3. **Consulta:** listagem, pesquisa por nome e indicação de estoque baixo.

As três telas são Painel de estoque, Cadastro de produtos e Movimentações. Os indicadores do painel fazem parte da consulta; os últimos 20 registros fazem parte da movimentação. Não há vendas, fornecedores, relatórios, edição, exclusão ou tela de login.

## Estrutura

```text
index.html              Três telas, formulários e navegação
config.js               URL e chave publicável; vazio ativa o modo local
css/styles.css          Identidade visual e responsividade
assets/favicon.svg      Ícone vetorial local
js/app.js               Interface, eventos, estados e feedback
js/domain.js            Validação, valores em centavos e regras de estoque
js/store.js             Persistência local e bloqueio entre abas
js/repository.js        Seleção de armazenamento e acesso ao Supabase
supabase/schema.sql     Tabelas, políticas de acesso e transações
scripts/serve.mjs       Servidor local sem dependências
scripts/build.mjs       Copia somente os arquivos públicos para dist/
tests/                  Testes automatizados
package-lock.json       Versões fixadas das dependências de teste
vercel.json             Build e cabeçalhos de publicação
```

## Executar localmente

Instale o Node.js 22 ou superior. Na pasta do projeto, execute:

```sh
npm run dev
```

Abra **http://localhost:3000**. Encerre com `Ctrl+C`. Não é necessário `npm install` para rodar o site, construir a pasta pública ou executar os testes de regras locais. Como alternativa, use a extensão Live Server do VS Code para servir `index.html`. Não abra o arquivo diretamente por `file://`: o projeto usa módulos JavaScript e bloqueios de escrita que precisam de localhost ou HTTPS.

### Modo local

Com os dois campos de `config.js` vazios, os dados são guardados em `localStorage`, na chave `estoque-facil:v1`. Um aviso identifica esse modo na interface. O saldo e a movimentação são gravados juntos, e a Web Locks API serializa gravações de abas da mesma origem.

Use um navegador atualizado, como Chrome, Edge ou Firefox. Os dados permanecem após recarregar a página, mas **limpar os dados do site remove o estoque local**. Outro navegador, porta ou endereço possui outro armazenamento. Não existe migração automática dos dados locais para o Supabase. O modo local funciona sem conexão externa depois de o servidor estar disponível.

## Configurar o banco online

1. Entre na sua conta Supabase e crie um projeto no plano gratuito. Guarde a senha do banco fora deste repositório.
2. No **SQL Editor**, execute todo o arquivo `supabase/schema.sql` em um projeto novo. O script pode ser repetido neste mesmo esquema; não use sobre tabelas preexistentes de outro sistema. Ele não insere produtos de exemplo.
3. Em **Authentication**, nas configurações de acesso, habilite **Allow anonymous sign-ins**. O SDK cria uma sessão automaticamente, sem solicitar e-mail ou senha. Mantenha os limites de requisição do serviço.
4. Obtenha a **Project URL** e a chave **Publishable key**, iniciada por `sb_publishable_`, nas configurações/API Keys ou no diálogo Connect do projeto.
5. Preencha `config.js`:

```js
window.ESTOQUE_CONFIG = Object.freeze({
  supabaseUrl: 'https://SEU-PROJETO.supabase.co',
  supabasePublishableKey: 'sb_publishable_SUA_CHAVE_PUBLICA',
});
```

Esse trecho é apenas um **exemplo de configuração**, não contém credenciais reais. O sistema exige a chave publicável moderna. Não use a chave legada JWT `anon`, `service_role`, `sb_secret_`, senha do banco nem tokens pessoais. A chave publicável foi criada para ficar visível no navegador; a proteção dos dados depende das políticas SQL, não de escondê-la. Este projeto estático não lê arquivos `.env` nem injeta variáveis do painel Vercel em tempo de execução.

6. Recarregue o site. A identificação deve mudar para **Supabase · online**. Cadastre um produto de teste e verifique a linha na tabela `products` pelo painel do Supabase.
7. Registre uma entrada ou saída. Confira `quantity` em `products` e o registro em `stock_movements`. Recarregue a página e confirme o saldo.

O modo online carrega o SDK `@supabase/supabase-js@2.49.1` pelo CDN `esm.sh` e requer internet. URL ou chave parcialmente preenchidas causam erro explícito; o sistema não troca silenciosamente para armazenamento local quando o banco falha.

### Acesso e limite deste MVP

Cada sessão anônima tem seu próprio estoque. A sessão é mantida no navegador; outro dispositivo ou uma janela anônima receberá outro estoque. **Limpar os dados do navegador perde o acesso à sessão, mesmo que os registros permaneçam no banco.** Localhost e o endereço publicado também são origens diferentes. Faça a apresentação no mesmo endereço e navegador utilizados no cadastro.

Essa é uma escolha de escopo para proteger os dados sem acrescentar autenticação visível às três funcionalidades. O MVP não oferece estoque compartilhado entre dispositivos nem recuperação de conta. Para a entrega escolar, apresente essa limitação; não o use como único registro de uma loja real.

As tabelas usam RLS por `owner_id`. O papel `anon` não recebe acesso às tabelas ou funções; a sessão anônima autenticada recebe o papel `authenticated`, restrito ao seu identificador. Escritas diretas nas tabelas são bloqueadas. As funções SQL validam os dados, usam o usuário da sessão e executam saldo + movimento em uma única transação. Bloqueios no banco impedem duas saídas de consumirem o mesmo saldo. IDs de solicitação evitam repetir uma operação ao tentar novamente após falha de rede, desde que os campos permaneçam iguais e a página não seja recarregada.

Se houver falha de conexão durante uma gravação, confirme o saldo/histórico antes de recarregar ou modificar os campos. A resposta pode ter se perdido depois de o banco salvar. A proteção contra repetição do formulário é mantida apenas durante a página atual.

## Regras de validação

- Nome e categoria obrigatórios, sem apenas espaços, com até 100 e 60 caracteres.
- Preço de R$ 0,00 a R$ 999.999,99, com no máximo duas casas decimais. Aceita `12,90` ou `12.90`; não aceita separador de milhar. Valores são armazenados como centavos inteiros.
- Quantidade inicial inteira entre 0 e 1.000.000. Cada movimentação exige inteiro entre 1 e 1.000.000; o saldo também não pode superar 1.000.000.
- Saída maior que o saldo é recusada e não cria registro.
- Estoque baixo: **0 a 5 unidades**. Zero recebe o rótulo “Sem estoque” e também entra no indicador de estoque baixo.
- Pesquisa por nome ignora maiúsculas e acentos. Nomes iguais são permitidos; categoria e saldo ajudam a identificar o produto na seleção.
- Texto informado é exibido com `textContent`, sem interpretação como HTML.

## Testar as três funcionalidades

Os dados abaixo são **exemplos de teste**, não dados reais de uma loja. Use um navegador/perfil separado para testes; o MVP não inclui exclusão de produtos.

| Passo | Ação | Resultado esperado |
| --- | --- | --- |
| 1 | Abrir uma instalação sem registros | Painel vazio, indicadores em zero e convite ao cadastro |
| 2 | Tentar cadastrar sem nome/categoria/preço/quantidade | Campos obrigatórios impedem o envio |
| 3 | Cadastrar “Café — exemplo”, categoria “Alimentos”, preço `12,90`, quantidade `10` | Sucesso; produto aparece com R$ 12,90 e 10 unidades |
| 4 | Tentar preço `-1` ou `12,345`, quantidade `-1` ou `1.5` | Erro; nenhum cadastro adicional |
| 5 | Registrar entrada de 5 unidades | Saldo 15 e registro de entrada |
| 6 | Registrar saída de 11 unidades | Saldo 4, registro de saída e indicação de estoque baixo |
| 7 | Tentar saída de 5 unidades | Erro de estoque insuficiente; saldo 4 e histórico intactos |
| 8 | Registrar saída de 4 unidades | Saldo zero e rótulo “Sem estoque” |
| 9 | Tentar movimentação de zero ou fracionada | Envio impedido |
| 10 | Pesquisar `CAFE`, depois um nome inexistente | Produto encontrado sem acento; estado de busca sem resultados |
| 11 | Recarregar e navegar entre as três telas | Dados e saldo preservados |
| 12 | Abrir em largura de 390 px e navegar com Tab | Navegação e formulários utilizáveis; tabela com rolagem horizontal própria |
| 13 | Em duas abas, tentar saídas que juntas ultrapassam o saldo | Apenas a saída compatível é salva |
| 14 | No modo online, abrir outra sessão/perfil | Estoque separado; sem acesso aos registros da primeira sessão |

Testes automatizados das regras e armazenamento:

```sh
npm test
npm run build
```

Para os testes adicionais, instale as duas dependências gratuitas de desenvolvimento:

```sh
npm ci
npm run test:db
npm run test:browser
```

O teste de banco usa PostgreSQL em WebAssembly (PGlite) com usuários isolados de teste; não acessa contas reais. O teste de navegador precisa de Chrome/Edge instalado, inicia e encerra um servidor na porta 3100, usa um perfil temporário e grava capturas em `test-results/` (ignorado pelo Git). Se o navegador estiver em outro caminho, defina `BROWSER_PATH`. Esses testes não inserem exemplos no armazenamento usado para a apresentação.

Neste ambiente, uma cópia portátil do Node foi baixada em `.tools/`, sem instalação global. Enquanto essa pasta existir, também é possível iniciar pelo PowerShell:

```powershell
& '.tools/node-v22.14.0-win-x64/node.exe' scripts/serve.mjs
```

O build gera `dist/` com apenas HTML, CSS, JavaScript e ícone. SQL, testes e documentação não são publicados. Consulte `TESTES.md` para os resultados obtidos durante a implementação e as verificações pendentes.

## Publicar no GitHub e na Vercel

Nenhum repositório ou deploy é criado pelos comandos de desenvolvimento ou build. Antes de publicar, confira no navegador se você está na conta correta do GitHub e da Vercel e se a integração GitHub está conectada à Vercel. O ambiente de desenvolvimento não presume que essas contas estejam conectadas.

1. Revise os arquivos. `config.js` pode conter somente URL e chave **publicável**. Não inclua `.env`, senhas, tokens ou cópias de dados. A pasta `.tools/` contém somente ferramentas temporárias de verificação e é ignorada pelo Git.
2. Crie um repositório vazio na conta GitHub verificada, por exemplo `estoque-facil`. Use a interface do GitHub/VS Code ou, com Git instalado, execute os comandos abaixo, substituindo o usuário:

```sh
git init
git add index.html config.js css assets js supabase scripts tests package.json package-lock.json vercel.json .gitignore README.md TESTES.md
git commit -m "Implementa MVP Estoque Fácil"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/estoque-facil.git
git push -u origin main
```

3. Na Vercel, use **Add New → Project** e importe o repositório. Escolha o preset **Other**, raiz do projeto, comando de build `npm run build` e diretório de saída `dist`. O `vercel.json` já declara essas opções.
4. Confirme a conta e o projeto e só então clique em **Deploy**. Não é necessário domínio pago. O plano Hobby atende à demonstração pessoal/escolar não comercial; uso comercial real deve observar os termos do provedor.
5. Abra a URL HTTPS gerada e execute novamente o roteiro. Para demonstrar persistência online, configure o Supabase antes do build e crie os exemplos nessa URL publicada.
6. Entregue os links do repositório e do site, junto com a descrição do problema, do usuário final, das três funcionalidades e os resultados dos testes. Novos pushes à branch conectada podem disparar novos deploys.

## Recuperação e diagnóstico

- **Node/npm não encontrado:** instale Node.js e reabra o terminal, ou use Live Server para abrir o site.
- **Dados locais inválidos:** o sistema não apaga o conteúdo. No DevTools → Application/Storage → Local Storage, copie o valor de `estoque-facil:v1` para um arquivo privado antes de qualquer alteração. Para reiniciar apenas um ambiente de teste, remova somente essa chave; isso apaga os registros locais daquele endereço.
- **Falha ao salvar localmente:** confira a permissão de armazenamento e o espaço do navegador.
- **Supabase indisponível:** confira internet, URL, chave publicável, projeto ativo, acesso anônimo e execução completa do SQL. Não altere para políticas públicas `using (true)` para contornar erros.
- **Estoque aparentemente desapareceu:** confira o endereço, a porta, o perfil do navegador e o modo local/online. Eles não compartilham os mesmos dados.
- **CAPTCHA exigido no Supabase:** este MVP não implementa widget CAPTCHA. A configuração básica pressupõe acesso anônimo sem esse desafio, em demonstração controlada. Para exposição ampla, revise a recomendação de proteção contra abuso do Supabase antes de usar esse fluxo.

## Referências oficiais

- [Sessões anônimas e suas limitações — Supabase](https://supabase.com/docs/guides/auth/auth-anonymous)
- [Chaves publicáveis e secretas — Supabase](https://supabase.com/docs/guides/getting-started/api-keys)
- [Configuração de build — Vercel](https://vercel.com/docs/builds/configure-a-build)
- [Plano Hobby — Vercel](https://vercel.com/docs/plans/hobby)

Não é necessário contratar serviços pagos para executar localmente ou apresentar este MVP dentro dos limites dos planos gratuitos.
