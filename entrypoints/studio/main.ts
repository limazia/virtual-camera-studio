import { browser } from 'wxt/browser';
import { ensureEngine, syncSites } from '@/src/messaging/background-client';
import { openEngineChannel } from '@/src/messaging/engine-channel';
import {
  type EngineState,
  STUDIO_PORT,
  type StudioCommand,
  type StudioEvent,
} from '@/src/messaging/studio-protocol';
import type { StudioErrorCode } from '@/src/shared/errors';
import { MEET } from '@/src/shared/sites';
import { receiveCamera } from '@/src/transport/receiver';
import { setUpSourcePicker } from './source-picker';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const preview = element<HTMLVideoElement>('preview');
const status = element('status');
const notice = element('notice');
const access = element<HTMLButtonElement>('access');
const toggle = element<HTMLButtonElement>('toggle');
const screen = element<HTMLButtonElement>('screen');

const meet = { origins: [MEET.match] };

async function showAccess(): Promise<void> {
  const allowed = await browser.permissions.contains(meet);
  access.textContent = allowed ? 'Desativar no Meet' : 'Ativar no Meet';
}

access.addEventListener('click', async () => {
  // The request must be the first await, or Chrome drops the user gesture.
  const activating = access.textContent === 'Ativar no Meet';
  const changed = activating
    ? await browser.permissions.request(meet)
    : await browser.permissions.remove(meet);
  if (changed && !(await syncSites())) {
    notice.textContent = 'O Chrome não aplicou a mudança. Recarregue a extensão e tente de novo.';
  } else if (changed) {
    notice.textContent = activating
      ? 'Meet ativado. Recarregue as abas do Meet que já estavam abertas.'
      : 'Meet desativado. Recarregue as abas do Meet. Ele pode voltar a usar sua webcam.';
  }
  await showAccess();
});

const SOURCE_ERRORS: Partial<Record<StudioErrorCode, string>> = {
  'permission-denied': 'O Chrome não liberou a webcam. Permita a câmera para esta página.',
  'device-missing': 'A webcam escolhida não está conectada. Conecte ou escolha outra.',
  'device-busy': 'Outro app está usando a webcam. Feche o app e escolha a webcam de novo.',
  'source-ended': 'A webcam foi desconectada. Conecte e escolha a webcam de novo.',
};

function describeState(state: EngineState): string {
  const { running, sourceError, siteConsumers, siteLost, output, stats } = state;
  const camera = running
    ? siteConsumers > 0
      ? 'No ar'
      : 'Câmera ligada, nenhum site usando'
    : siteConsumers > 0
      ? 'Câmera parada. O site vê o quadro "Câmera parada"'
      : 'Câmera parada';
  const lost = siteLost ? 'A conexão com o site caiu. Selecione a câmera de novo no Meet. ' : '';
  const problem = sourceError
    ? `${SOURCE_ERRORS[sourceError] ?? 'Não foi possível abrir a webcam. Escolha de novo.'} `
    : '';
  return `${lost}${problem}${camera}. ${output.width} × ${output.height}, ${stats.frameRate} de ${output.frameRate} FPS.`;
}

async function connect(): Promise<void> {
  await showAccess();
  await ensureEngine();
  const port = browser.runtime.connect({ name: STUDIO_PORT });
  const send = (command: StudioCommand) => port.postMessage(command);
  let running = false;
  let ready = false;

  port.onMessage.addListener((event: StudioEvent) => {
    if (event.type === 'state') {
      running = event.state.running;
      if (!ready) {
        ready = true;
        void setUpSourcePicker(
          element<HTMLSelectElement>('source'),
          element<HTMLButtonElement>('allow'),
          event.state.source,
          (source) => send({ type: 'set-source', source }),
          () => {
            notice.textContent =
              'O Chrome não liberou a webcam. Clique no ícone à esquerda do endereço desta página, permita a câmera e tente de novo.';
          },
        );
      }
      toggle.disabled = !running && event.state.source === null;
      screen.disabled = false;
      toggle.textContent = running ? 'Parar câmera' : 'Iniciar câmera';
      status.textContent = describeState(event.state);
    } else {
      notice.textContent = event.ok
        ? `Seletor de tela funcionou (${event.detail}). A captura já foi encerrada.`
        : `Seletor de tela não funcionou: ${event.detail}.`;
    }
  });
  port.onDisconnect.addListener(() => {
    toggle.disabled = true;
    screen.disabled = true;
    status.textContent = 'O motor da câmera parou. Recarregue esta página para reiniciar.';
  });
  toggle.addEventListener('click', () => send({ type: running ? 'stop' : 'start' }));
  screen.addEventListener('click', () => send({ type: 'check-screen-capture' }));

  const session = await receiveCamera(openEngineChannel(), {});
  preview.srcObject = new MediaStream([session.track]);
}

connect().catch(() => {
  status.textContent = 'Não foi possível abrir o preview. Recarregue esta página.';
});
