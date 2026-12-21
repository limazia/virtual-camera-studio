import {
  AppWindow,
  Clapperboard,
  Film,
  Image,
  type LucideIcon,
  Monitor,
  Type,
  Webcam,
} from 'lucide-react';
import type { StudioErrorCode } from '../shared/errors';
import type { SourceKind } from '../shared/source';

export const SOURCES: {
  kind: SourceKind;
  name: string;
  /** Fits under the icon in the studio. */
  short?: string;
  icon: LucideIcon;
}[] = [
  { kind: 'webcam', name: 'Webcam', icon: Webcam },
  { kind: 'video', name: 'Vídeo', icon: Film },
  { kind: 'image', name: 'Imagem', icon: Image },
  { kind: 'screen', name: 'Tela', icon: Monitor },
  { kind: 'window', name: 'Janela', icon: AppWindow },
  { kind: 'text', name: 'Quadro de texto', short: 'Texto', icon: Type },
  { kind: 'pattern', name: 'Padrão de teste', short: 'Teste', icon: Clapperboard },
];

/** Left in the studio's address by the side panel, where Chrome shows no camera prompt. */
export const WEBCAM_REQUEST = '#webcam';

export const OPENING: Record<SourceKind, string> = {
  webcam: 'Abrindo webcam…',
  video: 'Abrindo vídeo…',
  image: 'Abrindo imagem…',
  screen: 'Escolha a tela na janela do Chrome…',
  window: 'Escolha a janela na lista do Chrome…',
  text: 'Abrindo quadro de texto…',
  pattern: 'Abrindo padrão de teste…',
};

interface Problem {
  title: string;
  fix: string;
}

const PROBLEMS: Partial<Record<StudioErrorCode, Problem>> = {
  'permission-denied': {
    title: 'O Chrome não liberou a webcam',
    fix: 'No estúdio, clique no ícone à esquerda do endereço, permita a câmera e tente de novo.',
  },
  'webcam-blocked': {
    title: 'O macOS bloqueou a câmera',
    fix: 'Em Ajustes do Sistema, Privacidade e Segurança, Câmera, permita o Chrome. Depois reabra o Chrome.',
  },
  'device-missing': {
    title: 'A webcam não está conectada',
    fix: 'Conecte a webcam e tente de novo, ou escolha outra fonte.',
  },
  'device-busy': {
    title: 'A webcam está em uso por outro app',
    fix: 'Feche o app que está usando a câmera e tente de novo, ou escolha outra fonte.',
  },
  'screen-blocked': {
    title: 'O macOS bloqueou a captura de tela',
    fix: 'Em Ajustes do Sistema, Privacidade e Segurança, Gravação de Tela, permita o Chrome. Depois reabra o Chrome.',
  },
  'unsupported-file': {
    title: 'O Chrome não consegue abrir este arquivo',
    fix: 'Use vídeo MP4 ou WebM, ou imagem PNG, JPEG ou WebP.',
  },
};

export function describeProblem(code: StudioErrorCode, kind: SourceKind | undefined): Problem {
  if (code === 'source-ended') {
    return kind === 'webcam'
      ? {
          title: 'A webcam foi desconectada',
          fix: 'Conecte a webcam e tente de novo, ou escolha outra fonte.',
        }
      : { title: 'A captura terminou', fix: 'Escolha a tela ou a janela de novo.' };
  }
  return (
    PROBLEMS[code] ?? {
      title: 'Não foi possível abrir a fonte',
      fix: 'Tente de novo ou escolha outra fonte.',
    }
  );
}

export function problemNotice(code: StudioErrorCode, kind: SourceKind): string {
  const { title, fix } = describeProblem(code, kind);
  return `${title}. ${fix}`;
}
