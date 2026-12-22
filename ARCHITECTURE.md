# Arquitetura

```
Estúdio / Side Panel --comandos--> Motor (offscreen document) --quadros--> preview
                                      |
                                      | WebRTC local, um por consumidor
                                      v
Página do site: page-camera (MAIN) <-> page-bridge (ISOLATED) <-> sinalização

Service worker: cria e fecha o motor, confere o acesso aos sites

Motor: fonte -> ajustes -> gestos (opcional) -> camadas -> saída
```

## Partes

| Pasta                       | Responsabilidade                                                       |
| --------------------------- | ---------------------------------------------------------------------- |
| `entrypoints/`              | Service worker, motor, scripts da página, estúdio e Side Panel         |
| `src/engine`                | Dono do estado, das fontes e das conexões                              |
| `src/sources`               | Abrir, trocar e desligar fontes                                        |
| `src/pipeline`              | Worker que desenha cada quadro. Não conhece `chrome.*` nem a interface |
| `src/tracking`              | Contrato e execução de trackers                                        |
| `src/gestures`              | Reconhecimento de gestos e efeitos                                     |
| `src/transport`             | Conexão WebRTC local, dos dois lados                                   |
| `src/virtual-camera`        | Adaptação de `getUserMedia`, `enumerateDevices` e do track             |
| `src/messaging`             | Mensagens entre as partes, validadas com Zod                           |
| `src/ui`                    | Componentes e estado da interface                                      |
| `src/shared`, `src/storage` | Configurações, erros, sites e armazenamento                            |

## Decisões

**Motor no offscreen document.** É a única parte da extensão que mantém mídia aberta com o estúdio fechado e o site na frente. Numa aba comum, o Chrome reduz o ritmo quando ela fica atrás de outra: medimos 12 FPS em vez de 30. O service worker não serve, porque não tem APIs de mídia e pode ser encerrado a qualquer momento.

**WebRTC local para chegar à página.** `MediaStreamTrack` e `VideoFrame` não atravessam da extensão para a página. A conexão não usa STUN nem TURN e só aceita endereços locais. Custa uma compressão e cerca de 30 ms.

**A câmera é uma adaptação da página, não um dispositivo do sistema.** Um script troca duas funções de `navigator.mediaDevices`. Só responde a pedidos que citam o id da câmera virtual; os outros seguem para o navegador sem alteração. O nome identifica a extensão.

**Parar não encerra o track.** Se encerrasse, o site poderia abrir a webcam sozinho. O site recebe o quadro "Câmera parada". A captura de tela termina na hora. A webcam só continua se um preview estiver visível. Tirar o acesso da extensão a todos os sites também para a câmera.

**Ids com prefixo fixo.** Se a extensão não responder, um id salvo ainda é reconhecido e o pedido falha. Sem isso, o navegador trataria o id como sugestão e abriria a webcam.

**A fonte anterior fica até a próxima estar pronta.** Cancelar o seletor de tela, ou escolher uma fonte que não abre, não interrompe nada.

**Estado só no motor.** A interface o assina com `useSyncExternalStore`, por isso não há Zustand. O motor não acessa `chrome.storage`: a interface salva o que o motor informa, nunca o próprio clique, para duas páginas abertas não se desfazerem. O service worker entrega o estado salvo ao criar o motor.

**WebCodecs só pelo `VideoFrame` e pelo `ImageDecoder`.** O WebRTC já codifica. O `ImageDecoder` abre os GIFs das camadas um quadro por vez, porque um GIF inteiro decodificado pode ocupar gigabytes.

**Enquadramento guardado por tipo de fonte.** É uma fração do que sobra da imagem, medida na própria fonte. Por isso resiste a trocar resolução, espelhar e girar. Um arquivo novo começa centralizado.

**Só a última imagem é guardada.** O motor grava o arquivo no IndexedDB e a interface salva apenas o nome. Vídeos ficam de fora pelo tamanho.

**Camadas desenhadas no worker, por último.** Preview e site recebem a mesma imagem, os ajustes da fonte não afetam as camadas, e o tracker só vê a fonte. A posição é uma fração da saída, por isso resiste à troca de resolução e proporção. A lista é salva com as configurações. Os arquivos ficam no IndexedDB da extensão: a interface grava o arquivo antes de avisar o motor, e só o motor lê e apaga. Arquivos sem camada são apagados quando o motor fica ocioso, porque com o estúdio aberto um deles pode ser uma camada que ainda não foi avisada.

**Todos os sites, sem lista.** O manifesto declara os scripts para todo endereço `https://`, inclusive em frames, porque algumas chamadas rodam dentro de um. A primeira versão pedia acesso site por site; a troca foi decisão do usuário, para a câmera aparecer sozinha. O custo é um aviso de acesso amplo na instalação e uma análise mais rigorosa na Chrome Web Store. Em troca, o controle passa a ser a permissão de câmera: sem ela, o site não vê a câmera nem recebe o id. Os scripts são pequenos (cerca de 9 kB) e não carregam o Zod, que fica no motor. `src/shared/sites.ts` só guarda nomes para a interface.

## Permissões

| Permissão            | Motivo                                                                       |
| -------------------- | ---------------------------------------------------------------------------- |
| `storage`            | Configurações, tema e um identificador local usado para gerar o id da câmera |
| `offscreen`          | Motor                                                                        |
| `sidePanel`          | Controles durante a chamada                                                  |
| `https://*/*`        | Oferecer a câmera em qualquer site, automaticamente                          |
| `http://localhost/*` | Páginas em desenvolvimento e a página de testes                              |

## Segurança

A página é tratada como não confiável. Ela só pode pedir um stream, negociar a conexão, mudar o tamanho e fechar.

- `page-bridge` roda isolado da página e exige que o site já tenha permissão de câmera, tanto para informar o id quanto para abrir. Se ela for bloqueada durante o uso, corta o vídeo.
- O motor confere a origem de cada conexão e valida cada pedido com Zod. Comandos do estúdio só são aceitos de páginas da extensão.
- O service worker confere o acesso ao site a cada pedido e informa ao motor a lista atual. Limitar os sites da extensão no Chrome corta o vídeo na hora.
- No máximo quatro consumidores ao mesmo tempo.
- Um script da própria página consegue perceber que a câmera é uma extensão. Isso é intencional: ela não se apresenta como dispositivo do sistema.

## Gestos

`src/gestures` reconhece mãos e desenha efeitos. Vem desligado. Com ele ligado, só olha a webcam e vídeos: uma tela compartilhada pode mostrar as mãos de outra pessoa.

```
quadro -> recogniser.worker (MediaPipe) -> filter -> reação -> effects, sobre o vídeo
                                                           -> som, no motor
```

- **Reconhecimento:** `recogniser.worker` é um worker separado. Carregar e aquecer os modelos leva de décimos de segundo a alguns segundos, e o vídeo não espera por isso. A máscara da pessoa só é calculada enquanto a aura aparece.
- **Filtro:** um gesto vale depois de 400 ms parado, dispara uma vez até a mão soltar e descansa 1 s.
- **Efeitos:** o flash usa o canvas do pipeline. A aura usa WebGL em um canvas menor. Os dois entram antes das camadas.
- **Custo:** num Mac, com a câmera em 720p a 30 FPS, os gestos mantiveram 29 FPS. Em 1080p a 60 FPS, a saída caiu para 51 FPS.
- **Sem placa de vídeo:** o reconhecimento passa para o processador (`graphics.ts`). A placa simulada pelo Chrome levou 157 ms por quadro no mesmo Mac, contra 31 ms do processador, e perdia gestos. Com placa de verdade, ela segue na frente: 12 ms contra 19 ms. Sem WebGL nenhum, os gestos falham, porque o MediaPipe e a aura dependem dele.
- **Testar pela interface:** `try-gesture` faz o mesmo que o gesto faria.
- **Sons:** tocam no documento do motor. Só o usuário ouve, porque a câmera não leva áudio.
- **Falhas:** o vídeo continua sem gestos. Desligar e ligar tenta de novo.

Os modelos, com origem e licença, estão em `public/gestures`. O WebAssembly vem do pacote npm durante o build. O MediaPipe tenta enviar dados de uso ao Google. A CSP do manifesto, com `connect-src 'self'`, impede isso, e um teste confere.

### Outro tracker

O contrato está em `src/tracking/contract.ts`. `TrackingEngine` carrega o modelo e processa quadros. `TrackingAdapter` desenha o resultado e escolhe o sincronismo. `GestureTracker` é o exemplo, criado em `pipeline.worker.ts`.

| Modo      | Comportamento                                                               | Serve para                    |
| --------- | --------------------------------------------------------------------------- | ----------------------------- |
| `latest`  | Nunca atrasa a saída. Desenha o resultado mais recente sobre o quadro atual | Pontos do rosto, mãos, caixas |
| `aligned` | Cada quadro espera o próprio resultado. Custa atraso e pode custar FPS      | Segmentação de fundo          |

O tracker roda no worker do pipeline, recebe a imagem já ajustada e não pode fechar nem guardar o quadro. Se ele falhar, o vídeo continua. Modelos e WebAssembly precisam estar no pacote da extensão, e WebAssembly exige `'wasm-unsafe-eval'` na CSP do manifesto.

## Native Messaging: avaliação

Para aparecer em apps fora do Chrome, seria preciso instalar um componente nativo que registrasse uma câmera no sistema:

- **macOS:** uma Camera Extension (CoreMediaIO), dentro de um app assinado e notarizado, aprovada pelo usuário nos Ajustes do Sistema.
- **Windows:** uma câmera virtual do Media Foundation no Windows 11, ou um filtro DirectShow nas versões anteriores.
- **Linux:** o módulo `v4l2loopback`.

Native Messaging troca mensagens JSON e limita cada mensagem do app para o Chrome a 1 MB. Um quadro 1080p sem compressão passa disso, então ele serviria só para controle. O vídeo iria por outro caminho, como uma conexão WebRTC local com o app, que reaproveitaria `src/transport`.

Recomendação: fazer só se for necessário usar a câmera fora do Chrome. Custa um app por sistema, assinatura, instalador e atualização. A extensão atual continuaria igual, com o app como mais um consumidor.

## Riscos conhecidos

- Um site pode mudar a forma como pede ou valida a câmera.
- O Chrome já tem uma permissão de rede local e pode estendê-la ao WebRTC. A alternativa é enviar `ImageBitmap` por um iframe da extensão dentro da página, atrás da mesma interface de `src/transport`.
- Políticas de empresa podem bloquear extensões, captura de tela ou WebRTC.
