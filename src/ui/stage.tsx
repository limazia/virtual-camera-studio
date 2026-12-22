import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { siteNames } from '../shared/sites';
import type { SourceKind } from '../shared/source';
import { cn } from './cn';
import { type EngineView, engine } from './engine-store';
import { usePreview } from './hooks';
import { describeProblem, OPENING } from './messages';
import { Button } from './primitives/button';

export type OnAir = 'live' | 'on' | 'off';

export const onAir = ({ state }: EngineView): OnAir =>
  !state?.running ? 'off' : state.sites.length > 0 ? 'live' : 'on';

const TALLY: Record<OnAir, [string, string]> = {
  live: ['No ar', 'Em uso'],
  on: ['Câmera ligada', 'Pronta para o site'],
  off: ['Só você está vendo', 'Câmera parada'],
};

function Message({
  title,
  text,
  action,
  onAction,
  alert = false,
}: {
  title: string;
  text: string;
  action: string;
  onAction: () => void;
  alert?: boolean;
}) {
  return (
    <div
      role={alert ? 'alert' : undefined}
      className="absolute inset-0 flex flex-col items-center justify-center-safe gap-3 overflow-y-auto bg-stage p-4 text-center text-pretty"
    >
      {alert && <CircleAlert aria-hidden className="size-[18px] shrink-0" />}
      <h2 className="text-lg font-semibold sm:text-xl">{title}</h2>
      <p className="max-w-[46ch] text-stage-muted">{text}</p>
      <Button className="border-stage-foreground bg-stage-foreground text-stage" onClick={onAction}>
        {action}
      </Button>
    </div>
  );
}

const Waiting = ({ children }: { children: ReactNode }) => (
  <div role="status" className="absolute inset-0 grid place-items-center bg-stage-raised p-4">
    {children}
  </div>
);

/** The picture exactly as sites receive it, plus every reason why it might be missing. */
export function Stage({
  view,
  previewWidth,
  onChoose,
  editor,
  className,
}: {
  view: EngineView;
  previewWidth: number;
  onChoose: (kind: SourceKind) => void;
  /** Tools laid over the picture while there is one. */
  editor?: ReactNode;
  className?: string;
}) {
  const { state, failed, generation } = view;
  const preview = usePreview(generation, previewWidth);
  const air = onAir(view);
  const [left, standby] = TALLY[air];
  const watched = air === 'off' && (state?.sites.length ?? 0) > 0;
  const broken = air === 'live' && state?.sourceError;
  // Drawings open at once, so a message about them would only flicker.
  const switching =
    state?.opening && !['text', 'pattern'].includes(state.opening) && OPENING[state.opening];
  const used = air === 'live' ? `Em uso em ${siteNames(state?.sites ?? [])}` : standby;
  const seen = watched ? 'O site vê "Câmera parada"' : used;
  const right = switching || (broken ? 'O site vê "Fonte interrompida"' : seen);
  const kind = state?.source?.kind;

  const cover = (() => {
    if (failed) {
      return (
        <Message
          alert
          title="O motor da câmera não respondeu"
          text="Tente de novo. Se continuar, recarregue a extensão em chrome://extensions."
          action="Tentar de novo"
          onAction={() => engine.retry()}
        />
      );
    }
    if (!state) return <Waiting>Iniciando…</Waiting>;
    if (state.opening && (!state.source || state.sourceError)) {
      return <Waiting>{OPENING[state.opening]}</Waiting>;
    }
    if (state.sourceError) {
      const { title, fix } = describeProblem(state.sourceError, kind);
      const badFile = kind && state.sourceError === 'unsupported-file';
      return (
        <Message
          alert
          title={title}
          text={fix}
          action={badFile ? 'Escolher outro arquivo' : 'Tentar de novo'}
          onAction={() => (badFile ? onChoose(kind) : engine.send({ type: 'retry-source' }))}
        />
      );
    }
    if (!state.source) {
      return (
        <Message
          title="Escolha o que a câmera vai mostrar"
          text="Selecione uma fonte. Você confere a imagem aqui antes de iniciar."
          action="Usar webcam"
          onAction={() => onChoose('webcam')}
        />
      );
    }
    if (preview.status === 'connecting') return <Waiting>Abrindo preview…</Waiting>;
    if (preview.status === 'failed') {
      return (
        <Message
          alert
          title="O preview não abriu"
          text="A câmera pode continuar funcionando no site. Tente abrir o preview de novo."
          action="Tentar de novo"
          onAction={preview.retry}
        />
      );
    }
    return null;
  })();

  return (
    <section
      aria-label="Preview"
      data-air={air}
      className={cn(
        'overflow-hidden rounded-lg border-2 border-transparent bg-stage text-stage-foreground data-[air=live]:border-live',
        className,
      )}
    >
      <div
        role="status"
        className={cn(
          'flex min-h-9 items-center justify-between gap-3 px-4 text-sm text-stage-muted',
          air === 'live' && 'bg-live font-semibold text-live-foreground',
        )}
      >
        <span>{left}</span>
        <span>{right}</span>
      </div>
      <div className="relative aspect-video max-h-[calc(100dvh-260px)] min-h-52 w-full max-sm:max-h-[45dvh]">
        <video
          ref={preview.ref}
          autoPlay
          muted
          playsInline
          aria-label="Imagem da câmera"
          className="size-full object-contain"
        />
        {cover ?? editor}
      </div>
    </section>
  );
}
