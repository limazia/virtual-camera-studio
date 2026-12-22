# Virtual Camera Studio

[![CI](https://github.com/limazia/virtual-camera-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/limazia/virtual-camera-studio/actions/workflows/ci.yml)
[![Versão](https://img.shields.io/github/v/release/limazia/virtual-camera-studio?label=vers%C3%A3o)](https://github.com/limazia/virtual-camera-studio/releases/latest)

Extensão do Chrome que oferece uma câmera virtual em qualquer site que use câmera, como Google Meet, Microsoft Teams e Zoom, no espírito da OBS Virtual Camera. Você escolhe o que a câmera mostra, confere no preview e seleciona a câmera no site. O vídeo é processado no seu computador e nada é enviado a servidores da extensão, que não existem.

[![Demonstração: a foto é enquadrada, ganha um texto e um GIF por cima e aparece em uma chamada](.github/assets/demo.gif)](.github/assets/demo.mp4)

_Clique na demonstração para abrir o vídeo em 1080p. A chamada e as pessoas são ilustrações._

## O que faz

- **Fontes:** webcam, vídeo local, imagem, tela, janela, quadro de texto e padrão de teste.
- **Saída:** 480p, 720p ou 1080p; 24, 30 ou 60 quadros por segundo; 16:9, 4:3, 1:1 ou 9:16.
- **Enquadramento:** arraste a imagem no preview para escolher o que aparece e use o zoom para aproximar. Vale para webcam, vídeo, imagem, tela e janela.
- **Imagem:** encaixe, espelhar, girar, brilho, contraste e saturação.
- **Camadas:** até 8 textos, imagens ou GIFs por cima de qualquer fonte, inclusive da webcam. Arraste no preview para posicionar e puxe o canto para mudar o tamanho.
- **Gestos:** sinal de paz, joinha e mão aberta disparam flash, aura ou limpam os efeitos, com sons que só você ouve. Funcionam com webcam e vídeo. Você escolhe o que cada um faz.
- **Vídeo:** reproduzir, pausar, reiniciar e repetir.
- **Durante a chamada:** Side Panel com preview e controles, inclusive para mostrar e esconder camadas. O estúdio pode ficar fechado.

## Instalar

1. Baixe o `.zip` da [versão mais recente](https://github.com/limazia/virtual-camera-studio/releases/latest) e descompacte numa pasta que você não vá apagar.
2. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta descompactada.
4. Fixe o ícone da extensão na barra do Chrome.

Para atualizar, substitua o conteúdo da pasta pelo da versão nova, clique em recarregar na extensão e recarregue as abas dos sites.

### A partir do código

Precisa de Node.js 22 ou mais novo e do Yarn 1.

```bash
yarn install
```

```bash
yarn build
```

Depois, carregue a pasta `dist/chrome-mv3-production` como nos passos acima. A cada novo build, clique em recarregar na extensão e recarregue as abas dos sites.

## Usar em uma chamada

1. Clique no ícone da extensão. O Side Panel abre. **Abrir estúdio** mostra todos os controles.
2. Escolha uma fonte. Para a webcam, dê a permissão na página do estúdio.
3. Clique em **Iniciar câmera**.
4. Permita a câmera no site, como em qualquer chamada. Nas configurações de vídeo do site, escolha **Virtual Camera Studio (extension)**.

O Meet e outros sites espelham só o seu próprio preview, como em qualquer webcam. Os outros veem a imagem do lado certo.

**Parar câmera** não desconecta o site: ele passa a mostrar "Câmera parada". Assim o site não troca para a sua webcam sozinho.

## Privacidade

- A webcam só fica ligada enquanto a imagem aparece no preview ou num site.
- A captura de tela termina quando você para a câmera. Para mostrar de novo, escolha a tela outra vez.
- A extensão roda em todos os sites `https://` para a câmera aparecer sozinha. Ela só altera as funções de câmera da página e não lê o conteúdo.
- Um site sem permissão de câmera no Chrome não vê esta câmera. Um site com permissão pode abri-la sem perguntar de novo, como faria com uma webcam, e recebe o que ela estiver mostrando. Com a câmera parada, recebe só o aviso "Câmera parada".
- Para limitar os sites, abra os detalhes da extensão em `chrome://extensions` e mude **Acesso ao site**.
- A última imagem usada como fonte, até 25 MB, fica salva só neste computador e volta sozinha. Para apagar, abra **Configurações** e clique em **Esquecer**.
- Os gestos são reconhecidos neste computador, só com eles ligados. As imagens não são salvas nem enviadas.
- As imagens e os GIFs das camadas ficam salvos só neste computador, até você apagar a camada.

## Limitações

- Os gestos usam a placa de vídeo ou, sem ela, o processador. Precisam do WebGL ligado no Chrome. Num computador lento, a câmera pode perder quadros com eles ligados. Use 30 quadros por segundo se isso acontecer.
- Só existe dentro do Chrome. Não aparece nos apps instalados do Teams e do Zoom, no FaceTime nem em outros navegadores. Veja a avaliação de Native Messaging em [ARCHITECTURE.md](ARCHITECTURE.md).
- Só vídeo. O microfone continua sendo o que você escolhe no site.
- Vídeos, capturas e imagens com mais de 25 MB precisam ser escolhidos de novo depois que o Chrome reinicia, ou quando o estúdio fecha com a câmera parada.
- Cada arquivo de camada pode ter até 10 MB.
- Confirmado em chamada de verdade só no Google Meet. Os outros sites usam a mesma API do navegador, mas ainda precisam de confirmação.
- Um site pode mudar, ou recusar câmeras virtuais, e exigir ajustes na extensão.
- Uma versão futura do Chrome pode passar a pedir permissão de rede local para a conexão interna.

## Problemas comuns

| Problema                     | Solução                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------ |
| A câmera não aparece no site | Permita a câmera no site. Se a aba já estava aberta ao instalar ou atualizar, recarregue-a |
| "A imagem congelou"          | Desligue e ligue a câmera no site, ou selecione-a de novo                                  |
| Webcam em uso                | Feche o outro app e clique em **Tentar de novo**                                           |
| Webcam bloqueada no macOS    | Ajustes do Sistema, Privacidade e Segurança, Câmera, permita o Chrome e reabra-o           |
| Tela bloqueada no macOS      | Ajustes do Sistema, Privacidade e Segurança, Gravação de Tela, permita o Chrome e reabra-o |
| Imagem travando              | Reduza a resolução ou os quadros por segundo                                               |

## Desenvolver

Comandos, testes e regras em [CONTRIBUTING.md](CONTRIBUTING.md). Como funciona por dentro, e como adicionar tracking, em [ARCHITECTURE.md](ARCHITECTURE.md).
