# Contribuir

## Preparar

```bash
npm install
```

```bash
npx playwright install chromium
```

## Comandos

| Comando                                               | O que faz                                          |
| ----------------------------------------------------- | -------------------------------------------------- |
| `npm run dev`                                         | Abre o Chrome com a extensão e recarga automática  |
| `npm run build`                                       | Build de produção em `dist/chrome-mv3-production`  |
| `npm run zip`                                         | Build de produção e `.zip` em `dist/`              |
| `npm test`                                            | Testes unitários                                   |
| `npm run test:e2e`                                    | Testes no Chromium com a extensão carregada        |
| `npm run test:performance`                            | Mede FPS, atraso, CPU, memória e GPU. Abre janelas |
| `npm run test:page`                                   | Página de testes em `http://localhost:4599`        |
| `npm run typecheck`, `npm run lint`, `npm run format` | Tipos, lint e formatação                           |

Para testar em outra versão do Chromium, passe o executável em `CHROMIUM_PATH`.

A página de testes lista as câmeras, abre a virtual e mostra FPS, resolução e atraso. O atraso é lido de um código de tempo desenhado pela fonte **Padrão de teste**, sem espelhar nem girar.

## Regras

- Interface e documentação em português. Código, comentários e commits em inglês.
- Commits no padrão Conventional Commits, com o motivo no primeiro parágrafo e a mudança no segundo.
- Comece pelo teste. Mudança em mídia, permissão ou conexão precisa de teste no navegador.
- Antes de propor: `npm run lint`, `npm run typecheck`, `npm test` e `npm run test:e2e` sem erro.
- Não peça permissão nova sem registrar o motivo em [ARCHITECTURE.md](ARCHITECTURE.md).
- Nenhuma requisição externa, telemetria ou código remoto.

## Versões

Cada push na `main` roda o CI. Se tudo passar, o [semantic-release](https://semantic-release.gitbook.io) lê os commits desde a última tag e decide a versão:

| Commit                            | Versão          |
| --------------------------------- | --------------- |
| `feat`                            | Minor           |
| `fix`, `perf`, `docs`, `refactor` | Patch           |
| `!` no tipo ou `BREAKING CHANGE:` | Major           |
| `test`, `chore`, `build`, `ci`    | Não gera versão |

Ele atualiza o `package.json` e o `CHANGELOG.md`, cria a tag `vX.Y.Z` e publica o release com o `.zip` da extensão. Não mude a versão à mão.

## O que os testes não cobrem

Precisam de verificação manual no Chrome de verdade:

1. O pedido de acesso a cada site e a recarga da aba.
2. O seletor real de tela e janela, e a permissão de Gravação de Tela do macOS.
3. Selecionar a câmera no Meet, no Teams e no Zoom, com outra pessoa confirmando a imagem.
4. Efeitos de fundo do Meet e troca de câmera durante a chamada.
5. Quinze minutos de chamada sem queda.
