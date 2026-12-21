import { FlipVertical2, Pause, Play, Repeat, RotateCcw, RotateCw } from 'lucide-react';
import { useState } from 'react';
import type { EngineState, Playback } from '../messaging/studio-protocol';
import { ROTATIONS } from '../shared/settings';
import { MAX_TEXT_LENGTH, type SourceKind, type TextSource } from '../shared/source';
import { engine } from './engine-store';
import { Button } from './primitives/button';
import { fieldClass } from './primitives/field';

/** A list cannot choose its current item again, which these sources need. */
const REPICK: Partial<Record<SourceKind, string>> = {
  video: 'Trocar vídeo',
  image: 'Trocar imagem',
  screen: 'Trocar tela',
  window: 'Trocar janela',
};

function WebcamField({
  deviceId,
  webcams,
  onWebcam,
}: {
  deviceId: string;
  webcams: MediaDeviceInfo[];
  onWebcam: (deviceId: string) => void;
}) {
  return (
    <select
      aria-label="Dispositivo"
      className={fieldClass}
      value={deviceId}
      onChange={(event) => onWebcam(event.target.value)}
    >
      {webcams.every((webcam) => webcam.deviceId !== deviceId) && (
        <option value={deviceId}>Webcam desconectada</option>
      )}
      {webcams.map((webcam) => (
        <option key={webcam.deviceId} value={webcam.deviceId}>
          {webcam.label}
        </option>
      ))}
    </select>
  );
}

function TextFields({ source }: { source: TextSource }) {
  // Typing must not wait for the engine to echo each letter.
  const [draft, setDraft] = useState(source);
  const change = (part: Partial<TextSource>) => {
    const next = { ...draft, ...part };
    setDraft(next);
    engine.setSource(next);
  };
  const color = (label: string, key: 'color' | 'background') => (
    <input
      type="color"
      aria-label={label}
      title={label}
      value={draft[key]}
      onChange={(event) => change({ [key]: event.target.value })}
      className="focus-ring size-11 shrink-0 cursor-pointer rounded-md border border-input bg-card p-1"
    />
  );
  return (
    <>
      <input
        aria-label="Mensagem"
        placeholder="Mensagem"
        className={fieldClass}
        maxLength={MAX_TEXT_LENGTH}
        value={draft.text}
        onChange={(event) => change({ text: event.target.value })}
      />
      {color('Cor do texto', 'color')}
      {color('Cor do fundo', 'background')}
    </>
  );
}

function PlaybackButtons({ playing, loop }: Playback) {
  const Icon = playing ? Pause : Play;
  return (
    <>
      <Button
        size="icon"
        aria-label={playing ? 'Pausar' : 'Reproduzir'}
        onClick={() => engine.send({ type: 'playback', action: playing ? 'pause' : 'play' })}
      >
        <Icon aria-hidden />
      </Button>
      <Button
        size="icon"
        aria-label="Reiniciar vídeo"
        title="Reiniciar vídeo"
        onClick={() => engine.send({ type: 'playback', action: 'restart' })}
      >
        <RotateCcw aria-hidden />
      </Button>
      <Button
        size="icon"
        aria-label="Repetir"
        title="Repetir"
        aria-pressed={loop}
        onClick={() => engine.send({ type: 'playback', action: loop ? 'loop-off' : 'loop-on' })}
      >
        <Repeat aria-hidden />
      </Button>
    </>
  );
}

/** What the current source offers, plus how its picture is turned. Sits under the preview. */
export function SourceControls({
  state,
  webcams,
  onWebcam,
  onChoose,
}: {
  state: EngineState;
  webcams: MediaDeviceInfo[];
  onWebcam: (deviceId: string) => void;
  onChoose: (kind: SourceKind) => void;
}) {
  const { source, playback } = state;
  const { mirror, rotation } = state.settings;
  const repick = source && REPICK[source.kind];
  const turn = () => {
    const next = (ROTATIONS.indexOf(rotation) + 1) % ROTATIONS.length;
    engine.setSettings({ rotation: ROTATIONS[next] ?? 0 });
  };
  return (
    <div className="flex min-w-0 grow basis-60 flex-wrap gap-2">
      <div
        className={`flex min-w-0 grow flex-wrap gap-2 empty:hidden ${source?.kind === 'text' ? 'basis-60' : 'basis-40'}`}
      >
        {source?.kind === 'webcam' && webcams.length > 0 && (
          <WebcamField deviceId={source.deviceId} webcams={webcams} onWebcam={onWebcam} />
        )}
        {source?.kind === 'text' && (
          <div className="flex min-w-0 grow gap-2">
            <TextFields source={source} />
          </div>
        )}
        {playback && <PlaybackButtons {...playback} />}
        {repick && (
          <Button className="grow" onClick={() => onChoose(source.kind)}>
            {repick}
          </Button>
        )}
      </div>
      <div className="flex gap-2">
        <Button
          size="icon"
          aria-label="Espelhar"
          title="Espelhar"
          aria-pressed={mirror}
          onClick={() => engine.setSettings({ mirror: !mirror })}
        >
          <FlipVertical2 aria-hidden />
        </Button>
        <Button
          size={rotation === 0 ? 'icon' : 'default'}
          className={rotation === 0 ? '' : 'border-input bg-accent px-2 tabular-nums'}
          aria-label={`Girar ${rotation}°`}
          title="Girar 90°"
          onClick={turn}
        >
          <RotateCw aria-hidden />
          {rotation !== 0 && `${rotation}°`}
        </Button>
      </div>
    </div>
  );
}
