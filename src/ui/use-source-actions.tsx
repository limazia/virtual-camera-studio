import { type ReactNode, useRef, useState } from 'react';
import type { EngineState } from '../messaging/studio-protocol';
import type { FileSource, SourceKind, TextSource } from '../shared/source';
import { engine } from './engine-store';
import { useWebcams } from './hooks';

export const DEFAULT_TEXT: TextSource = {
  kind: 'text',
  text: 'Volto em 5 minutos',
  color: '#ffffff',
  background: '#23405c',
};

/** What happens when the user picks each kind of source. */
export function useSourceActions(state: EngineState | null, onWebcamBlocked?: () => void) {
  const { webcams, request } = useWebcams();
  const [notice, setNotice] = useState<string | null>(null);
  const video = useRef<HTMLInputElement>(null);
  const image = useRef<HTMLInputElement>(null);
  const text = useRef(DEFAULT_TEXT);
  if (state?.source?.kind === 'text') text.current = state.source;

  const chooseWebcam = (deviceId: string) => engine.setSource({ kind: 'webcam', deviceId });

  const askForWebcam = async () => {
    if (onWebcamBlocked) return onWebcamBlocked();
    try {
      const deviceId = await request();
      if (deviceId) chooseWebcam(deviceId);
      else setNotice('Nenhuma webcam encontrada. Conecte uma e tente de novo.');
    } catch (error) {
      const missing = error instanceof DOMException && error.name === 'NotFoundError';
      setNotice(
        missing
          ? 'Nenhuma webcam encontrada. Conecte uma e tente de novo.'
          : 'O Chrome não liberou a webcam. Clique no ícone à esquerda do endereço desta página, permita a câmera e tente de novo.',
      );
    }
  };

  const choose = (kind: SourceKind) => {
    setNotice(null);
    if (kind === 'webcam') {
      const first = webcams[0]?.deviceId;
      if (first) chooseWebcam(first);
      else void askForWebcam();
    } else if (kind === 'video') video.current?.click();
    else if (kind === 'image') image.current?.click();
    else if (kind === 'text') engine.setSource(text.current);
    else engine.setSource({ kind });
  };

  const fileInput = (kind: FileSource['kind'], ref: typeof video): ReactNode => (
    <input
      ref={ref}
      type="file"
      accept={`${kind}/*`}
      hidden
      data-file={kind}
      onChange={({ currentTarget }) => {
        const file = currentTarget.files?.[0];
        // Lets the same file be chosen again.
        currentTarget.value = '';
        if (file) engine.openFile({ kind, file });
      }}
    />
  );

  return {
    choose,
    chooseWebcam,
    webcams,
    notice,
    inputs: (
      <>
        {fileInput('video', video)}
        {fileInput('image', image)}
      </>
    ),
  };
}
