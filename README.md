# Virtual Camera Studio

Extensão do Chrome que oferece uma câmera virtual no Google Meet. O vídeo é processado no seu computador.

**Estado atual:** versão de validação. Mostra sua webcam ou um padrão de teste. As outras fontes e a interface final ainda não foram feitas.

## Carregar no Chrome

1. Rode `npm install` e `npm run build`.
2. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta `dist/chrome-mv3-production`.

## Validar no Meet

1. Clique no ícone da extensão, depois em **Usar minha webcam**, e permita a câmera. O preview deve mostrar você.
2. Clique em **Ativar no Meet** e aceite o pedido do Chrome.
3. Recarregue a aba do Meet, ou abra `https://meet.google.com/new`, e permita a câmera.
4. Em Configurações, Vídeo, Câmera, escolha **Virtual Camera Studio (extension)**. Deve aparecer "Câmera parada".
5. No estúdio, clique em **Iniciar câmera**. O Meet deve mostrar sua webcam. Ele espelha só o seu próprio preview, como em qualquer webcam.
6. Clique em **Parar câmera**. O Meet deve voltar para "Câmera parada", sem abrir sua webcam.
7. No estúdio, clique em **Testar seletor de tela** e escolha uma tela.

## Desenvolver

| Comando                                               | O que faz                                                                                  |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `npm run dev`                                         | Abre o Chrome com recarga automática                                                       |
| `npm test`                                            | Testes unitários                                                                           |
| `npm run test:e2e`                                    | Testes no Chromium com a extensão carregada. Antes, rode `npx playwright install chromium` |
| `npm run test:page`                                   | Página de testes em `http://localhost:4599`                                                |
| `npm run typecheck`, `npm run lint`, `npm run format` | Tipos, lint e formatação                                                                   |

A página de testes só funciona nos builds de desenvolvimento e de testes. O build de produção acessa apenas o Meet, e só depois que você ativa.
