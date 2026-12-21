# Virtual Camera Studio

Extensão do Chrome que oferece uma câmera virtual no Google Meet, no espírito da OBS Virtual Camera. Você escolhe o que a câmera mostra, confere no preview e seleciona a câmera no Meet. O vídeo é processado no seu computador e nada é enviado a servidores da extensão, que não existem.

## O que faz

- **Fontes:** webcam, vídeo local, imagem, tela, janela, quadro de texto e padrão de teste.
- **Saída:** 480p, 720p ou 1080p; 24, 30 ou 60 quadros por segundo; 16:9, 4:3, 1:1 ou 9:16.
- **Imagem:** encaixe, espelhar, girar, brilho, contraste e saturação.
- **Vídeo:** reproduzir, pausar, reiniciar e repetir.
- **Durante a chamada:** Side Panel com preview e controles. O estúdio pode ficar fechado.

## Instalar

Precisa de Node.js 22 ou mais novo.

```bash
npm install
```

```bash
npm run build
```

1. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
2. Clique em **Carregar sem compactação** e escolha a pasta `dist/chrome-mv3-production`.
3. Fixe o ícone da extensão na barra do Chrome.

Depois de um novo build, clique em recarregar na extensão e recarregue as abas do Meet.

## Usar no Meet

1. Clique no ícone da extensão. O Side Panel abre. **Abrir estúdio** mostra todos os controles.
2. Clique em **Ativar no Meet** e aceite o pedido do Chrome. Recarregue as abas do Meet já abertas.
3. Escolha uma fonte. Para a webcam, dê a permissão na página do estúdio.
4. Clique em **Iniciar câmera**.
5. No Meet, em Configurações, Vídeo, escolha **Virtual Camera Studio (extension)**.

O Meet espelha só o seu próprio preview, como em qualquer webcam. Os outros veem a imagem do lado certo.

**Parar câmera** não desconecta o Meet: ele passa a mostrar "Câmera parada". Assim o Meet não troca para a sua webcam sozinho.

## Privacidade

- A webcam só fica ligada enquanto a imagem aparece no preview ou num site.
- A captura de tela termina quando você para a câmera. Para mostrar de novo, escolha a tela outra vez.
- A extensão só acessa o Meet, e só depois que você ativa. **Configurações** desativa.
- Um site só recebe vídeo quando seleciona esta câmera e tem permissão de câmera no Chrome.

## Limitações

- Só existe dentro do Chrome. Não aparece no Zoom instalado, no FaceTime nem em outros navegadores. Veja a avaliação de Native Messaging em [ARCHITECTURE.md](ARCHITECTURE.md).
- Só vídeo. O microfone continua sendo o que você escolhe no Meet.
- Arquivos e capturas precisam ser escolhidos de novo depois que o Chrome reinicia, ou quando o estúdio fecha com a câmera parada.
- O Meet pode mudar e exigir ajustes na extensão.
- Uma versão futura do Chrome pode passar a pedir permissão de rede local para a conexão interna.

## Problemas comuns

| Problema                     | Solução                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------ |
| A câmera não aparece no Meet | Confirme que o Meet está ativado e recarregue a aba                                        |
| "A imagem no Meet congelou"  | Desligue e ligue a câmera no Meet, ou selecione-a de novo                                  |
| Webcam em uso                | Feche o outro app e clique em **Tentar de novo**                                           |
| Webcam bloqueada no macOS    | Ajustes do Sistema, Privacidade e Segurança, Câmera, permita o Chrome e reabra-o           |
| Tela bloqueada no macOS      | Ajustes do Sistema, Privacidade e Segurança, Gravação de Tela, permita o Chrome e reabra-o |
| Imagem travando              | Reduza a resolução ou os quadros por segundo                                               |

## Desenvolver

Comandos, testes e regras em [CONTRIBUTING.md](CONTRIBUTING.md). Como funciona por dentro, e como adicionar tracking, em [ARCHITECTURE.md](ARCHITECTURE.md).
