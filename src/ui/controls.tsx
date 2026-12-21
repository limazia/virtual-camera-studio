import { FlipVertical2, Pause, Play, Repeat, RotateCcw, Video, VideoOff } from 'lucide-react';
import type { EngineState } from '../messaging/studio-protocol';
import { cn } from './cn';
import { engine } from './engine-store';
import { type SiteAccess, useStruggling } from './hooks';
import { Button } from './primitives/button';

export function StartButton({
  state,
  access,
  className,
}: {
  state: EngineState | null;
  access: SiteAccess;
  className?: string;
}) {
  if (access.any === false) {
    return (
      <Button variant="primary" className={className} onClick={() => void access.change(true)}>
        Ativar no Meet
      </Button>
    );
  }
  const running = state?.running ?? false;
  const Icon = running ? VideoOff : Video;
  return (
    <Button
      variant={running ? 'outline' : 'primary'}
      className={cn('min-w-[172px]', running && 'border-input', className)}
      disabled={!running && !state?.source}
      onClick={() => engine.send({ type: running ? 'stop' : 'start' })}
    >
      <Icon aria-hidden />
      {running ? 'Parar câmera' : 'Iniciar câmera'}
    </Button>
  );
}

export function PlaybackBar({ state }: { state: EngineState | null }) {
  const playback = state?.playback;
  if (!playback) return null;
  const { playing, loop } = playback;
  const Icon = playing ? Pause : Play;
  return (
    <>
      <Button onClick={() => engine.send({ type: 'playback', action: playing ? 'pause' : 'play' })}>
        <Icon aria-hidden />
        {playing ? 'Pausar' : 'Reproduzir'}
      </Button>
      <Button
        size="icon"
        aria-label="Reiniciar vídeo"
        onClick={() => engine.send({ type: 'playback', action: 'restart' })}
      >
        <RotateCcw aria-hidden />
      </Button>
      <Button
        aria-pressed={loop}
        onClick={() => engine.send({ type: 'playback', action: loop ? 'loop-off' : 'loop-on' })}
      >
        <Repeat aria-hidden />
        Repetir
      </Button>
    </>
  );
}

export function MirrorButton({ state }: { state: EngineState | null }) {
  const mirror = state?.settings.mirror ?? false;
  return (
    <Button
      aria-pressed={mirror}
      disabled={!state}
      onClick={() => engine.setSettings({ mirror: !mirror })}
    >
      <FlipVertical2 aria-hidden />
      Espelhar
    </Button>
  );
}

const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export function Stats({ state }: { state: EngineState | null }) {
  if (!state) return null;
  const { output, stats } = state;
  const items: [string, string, string?][] = [
    ['Saída', `${output.width} × ${output.height}`],
    ['FPS', decimal.format(stats.frameRate), ` de ${output.frameRate}`],
    ['Processamento', `${decimal.format(stats.processingMs)} ms`],
    ['Descartados/s', decimal.format(stats.dropped)],
  ];
  return (
    <dl
      data-testid="stats"
      className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground tabular-nums"
    >
      {items.map(([label, value, suffix]) => (
        <div key={label} className="flex gap-1">
          <dt>{label}</dt>
          <dd>
            <span className="font-medium text-foreground">{value}</span>
            {suffix}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Things worth telling the user that do not replace the picture. */
export function Notices({
  state,
  messages,
}: {
  state: EngineState | null;
  messages: (string | null)[];
}) {
  const struggling = useStruggling(state);
  const all = [
    ...messages,
    state?.siteLost ? 'A conexão com o site caiu. Selecione a câmera de novo no Meet.' : null,
    struggling
      ? 'Seu computador não está acompanhando esta configuração. Reduza a resolução ou os quadros por segundo.'
      : null,
  ].filter((message) => message !== null);
  return (
    <div role="status" className="flex flex-col gap-2 empty:hidden">
      {all.map((message) => (
        <p key={message} className="max-w-[75ch] rounded-md bg-accent px-3 py-2">
          {message}
        </p>
      ))}
    </div>
  );
}
