# Verificação do Estoque Fácil

Data: **6 de dezembro de 2026**. Ambiente: Windows, Node.js portátil 22.14.0, Chrome instalado, Playwright Core e PostgreSQL local via PGlite. Nenhum teste usou dados reais de comércio. Os exemplos foram criados em memória ou em perfis temporários do navegador.

## Resultados

| Verificação | Resultado |
| --- | --- |
| 10 testes automatizados de regras e armazenamento | Todos passaram |
| Sintaxe JavaScript dos módulos e teste de navegador | Passou |
| Cadastro completo na interface e obrigatoriedade dos campos | Passou |
| Rejeição de preços inválidos, negativos e quantidades fracionadas | Passou |
| Entrada, saída e saída igual ao saldo | Passou |
| Saída acima do saldo, sem alterar histórico ou quantidade | Passou |
| Pesquisa sem distinguir caixa/acentos e estado sem resultados | Passou |
| Indicadores e rótulos de estoque baixo e zerado | Passou |
| Persistência após recarregar a página | Passou |
| Duas abas disputando o mesmo saldo local | Passou: somente uma saída foi aceita |
| Repetição da mesma solicitação | Passou: sem duplicação |
| Falha de armazenamento e conteúdo corrompido | Passou: erro informado e dados anteriores preservados |
| Texto contendo marcação HTML | Passou: exibido como texto, sem criar elementos |
| Navegação entre exatamente três telas | Passou |
| Larguras de 320, 390 e 1440 pixels | Passou: sem rolagem horizontal na página; tabelas rolam no próprio contêiner |
| Navegação básica por teclado | Passou; não substitui auditoria completa de acessibilidade |
| Configuração Supabase incompleta | Passou: erro explícito e formulário bloqueado, sem gravar localmente |
| Erros JavaScript não tratados durante o roteiro de navegador | Nenhum |
| Execução e reaplicação do SQL em PostgreSQL local | Passou |
| Funções SQL: cadastro, baixa, limites, repetição e rollback | Passou |
| RLS: usuário B não lê nem movimenta produtos do usuário A | Passou |
| Bloqueio de escrita direta e acesso sem sessão autenticada | Passou |
| Build dos arquivos públicos em `dist/` | Passou |

O primeiro roteiro de navegador detectou uma checagem inadequada do estado desabilitado de um `fieldset` no próprio teste. A checagem foi corrigida para verificar os campos e o botão efetivamente bloqueados. A revisão visual também levou a ajustes no espaçamento da pesquisa e na apresentação das tabelas em telas pequenas. O roteiro completo passou após as correções.

## Reproduzir

```sh
npm test
npm ci
npm run test:db
npm run test:browser
npm run build
```

O teste de navegador usa Chrome/Edge já instalado e gera capturas em `test-results/`. A pasta é ignorada pelo Git, e os perfis temporários são encerrados ao fim do teste. Os testes não preenchem a aplicação usada pelo estudante.

## Limites do que foi verificado

- O PostgreSQL local valida SQL, transações e permissões com uma função `auth.uid()` simulada. Não valida a API HTTP, o serviço Auth ou a rede do Supabase.
- A concorrência entre abas foi exercitada no armazenamento local. O SQL implementa bloqueios transacionais; duas conexões simultâneas em um Supabase real ainda devem ser verificadas depois da configuração.
- Não foi configurado um projeto Supabase real: URL e chave continuam vazias. Portanto, a autenticação anônima, a renovação da sessão e a persistência online ponta a ponta ainda não foram verificadas.
- Nenhuma conta GitHub ou Vercel foi autenticada/verificada nesta execução. Nenhum repositório foi criado ou enviado; nenhum deploy foi executado.
- O teste responsivo redimensiona Chrome desktop. Não substitui uma execução em aparelhos físicos ou testes específicos de Safari/Firefox.

## O que falta para a entrega escolar

1. Configurar um projeto Supabase gratuito conforme `README.md` e executar o roteiro na modalidade online, se a avaliação exigir banco online.
2. Conferir as contas GitHub e Vercel, publicar o código e fazer o deploy seguindo o guia.
3. Repetir o roteiro na URL HTTPS publicada e guardar as evidências de teste da entrega.
4. Apresentar problema, objetivo, usuário final e as três funcionalidades. Explicar que a sessão anônima mantém estoques separados por navegador e que limpar a sessão perde o acesso aos dados online daquela sessão.
5. Registrar no trabalho como a IA foi usada: definição do escopo, geração do código, revisão das regras, execução de testes e correção dos problemas encontrados.

O MVP local está funcional. A integração Supabase foi implementada e o SQL foi validado localmente, mas a conexão real e a publicação permanecem pendentes.
