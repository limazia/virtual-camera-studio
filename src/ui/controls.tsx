import { Video, VideoOff } from 'lucide-react';
import type { EngineState } from '../messaging/studio-protocol';
import { siteName } from '../shared/sites';
import { cn } from './cn';
import { type EngineView, engine } from './engine-store';
import { useLimitedAccess, useStruggling } from './hooks';
import { problemNotice } from './messages';
import { Button } from './primitives/button';

export function StartButton({
  state,
  className,
}: {
  state: EngineState | null;
  className?: string;
}) {
  const running = state?.running ?? false;
  const Icon = running ? VideoOff : Video;
  return (
    <Button
      variant={running ? 'outline' : 'primary'}
      className={cn('min-w-[172px]', running && 'border-input', className)}
      disabled={!running && (!state?.source || state.sourceError !== null)}
      onClick={() => engine.send({ type: running ? 'stop' : 'start' })}
    >
      <Icon aria-hidden />
      {running ? 'Parar câmera' : 'Iniciar câmera'}
    </Button>
  );
}

const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export function Stats({ state }: { state: EngineState | null }) {
  if (!state) return null;
  const { output, stats } = state;
  const signal = state.source !== null && state.sourceError === null;
  const items: [string, string, string?][] = [
    ['Saída', `${output.width} × ${output.height}`],
    signal
      ? ['FPS', decimal.format(stats.frameRate), ` de ${output.frameRate}`]
      : ['FPS', 'sem sinal'],
    ['Processamento', signal ? `${decimal.format(stats.processingMs)} ms` : '--'],
    ['Descartados/s', signal ? decimal.format(stats.dropped) : '--'],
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
  view: { state, lostSite },
  messages,
}: {
  view: EngineView;
  messages: (string | null)[];
}) {
  const struggling = useStruggling(state);
  const access = useLimitedAccess();
  const all = [
    ...messages,
    lostSite
      ? `${siteName(lostSite)}: a imagem congelou. ${state?.running ? '' : 'Inicie a câmera aqui. '}Desligue e ligue a câmera no site, ou selecione-a de novo.`
      : null,
    state?.failedSwitch
      ? `${problemNotice(state.failedSwitch.code, state.failedSwitch.kind)} A fonte anterior continua ativa.`
      : null,
    struggling
      ? 'Seu computador não está acompanhando esta configuração. Reduza a resolução ou os quadros por segundo.'
      : null,
  ].filter((message) => message !== null);
  return (
    <>
      <div role="status" className="flex flex-col gap-2 empty:hidden">
        {all.map((message) => (
          <p key={message} className="max-w-[75ch] rounded-md bg-accent px-3 py-2">
            {message}
          </p>
        ))}
      </div>
      {access.limited && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-accent px-3 py-2">
          <p>O Chrome limitou esta extensão a alguns sites.</p>
          <Button onClick={access.allow}>Permitir em todos</Button>
        </div>
      )}
    </>
  );
}
