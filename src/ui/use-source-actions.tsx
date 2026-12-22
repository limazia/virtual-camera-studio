import { type ReactNode, useRef, useState } from 'react';
import type { EngineState } from '../messaging/studio-protocol';
import type { FileSource, SourceKind, TextSource } from '../shared/source';
import { webcamError } from '../sources/capture';
import { engine } from './engine-store';
import { useWebcams } from './hooks';
import { problemNotice } from './messages';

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
    if (onWebcamBlocked) {
      onWebcamBlocked();
      return setNotice('Permita a webcam na aba do estúdio. Depois escolha Webcam aqui de novo.');
    }
    try {
      const deviceId = await request();
      if (deviceId) chooseWebcam(deviceId);
      else setNotice(problemNotice('device-missing', 'webcam'));
    } catch (error) {
      const code = error instanceof DOMException ? webcamError(error) : 'capture-failed';
      setNotice(problemNotice(code, 'webcam'));
    }
  };

  const choose = (kind: SourceKind) => {
    setNotice(null);
    // The request another page left in the address has been answered.
    if (location.hash) location.hash = '';
    if (kind === 'webcam') {
      const known = webcams.find(({ deviceId }) => deviceId === engine.lastWebcam) ?? webcams[0];
      if (known) chooseWebcam(known.deviceId);
      else void askForWebcam();
    } else if (kind === 'video') video.current?.click();
    else if (kind === 'image') {
      // With a picture on screen, or none to come back to, the user wants to pick one.
      if (state?.savedImage && state.source?.kind !== 'image')
        engine.send({ type: 'reopen-image' });
      else image.current?.click();
    } else if (kind === 'text') engine.setSource(text.current);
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
