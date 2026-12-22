import { Play } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import type { EngineState } from '../messaging/studio-protocol';
import {
  EFFECTS,
  type Effect,
  GESTURE_KINDS,
  GESTURES,
  type Gesture,
  SOUNDS,
  type Sound,
} from '../shared/gestures';
import { cn } from './cn';
import { engine } from './engine-store';
import { Group, rowClass } from './group';
import { Button } from './primitives/button';
import { Select } from './primitives/select';
import { Slider } from './primitives/slider';
import { Switch } from './primitives/switch';

const NAMES: Record<Gesture, string> = {
  peace: 'Sinal de paz',
  'thumbs-up': 'Joinha',
  'open-hand': 'Mão aberta',
};
const EFFECT_NAMES: Record<Effect, string> = {
  none: 'Nenhum',
  flash: 'Flash',
  aura: 'Aura',
  clear: 'Limpar efeitos',
};
const SOUND_NAMES: Record<Sound, string> = {
  none: 'Nenhum',
  shutter: 'Disparo de câmera',
  energy: 'Energia',
  teleport: 'Teletransporte',
};

type Reaction = EngineState['gestures']['reactions'][Gesture];

function summary({ enabled, effect, sound }: Reaction): string {
  if (!enabled) return 'Desligado';
  const parts = [
    effect === 'none' ? null : EFFECT_NAMES[effect],
    sound === 'none' ? null : `som de ${SOUND_NAMES[sound].toLowerCase()}`,
  ].filter((part) => part !== null);
  const text = parts.join(' e ') || 'Não faz nada';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const SEEN_MS = 1500;

/** The gesture made just now. One made before this page opened does not count. */
function useSeen({ lastGesture }: EngineState): Gesture | null {
  const count = lastGesture?.count ?? 0;
  const [expired, setExpired] = useState(count);
  useEffect(() => {
    const timer = setTimeout(() => setExpired(count), SEEN_MS);
    return () => clearTimeout(timer);
  }, [count]);
  return lastGesture && count !== expired ? lastGesture.gesture : null;
}

function Status({ state: { source, gestureStatus } }: { state: EngineState }) {
  const suitable = source !== null && GESTURE_KINDS.includes(source.kind);
  const message = !suitable
    ? 'Os gestos funcionam com webcam ou vídeo. Escolha uma dessas fontes.'
    : gestureStatus === 'loading'
      ? 'Preparando os gestos. O vídeo continua normal.'
      : gestureStatus === 'failed'
        ? 'Os gestos pararam de funcionar. O vídeo continua normal.'
        : null;
  return (
    <>
      <p role="status" className="rounded-md bg-accent px-3 py-2 empty:hidden">
        {message}
      </p>
      {suitable && gestureStatus === 'failed' && (
        <Button
          className="mt-2"
          onClick={() => {
            engine.setGestures({ enabled: false });
            engine.setGestures({ enabled: true });
          }}
        >
          Tentar de novo
        </Button>
      )}
    </>
  );
}

const MainSwitch = ({ enabled }: { enabled: boolean }) => (
  <Switch
    aria-label="Gestos"
    checked={enabled}
    onCheckedChange={(next) => engine.setGestures({ enabled: next })}
  />
);

function Choice<T extends string>({
  label,
  value,
  options,
  names,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  names: Record<T, string>;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className={`${rowClass} grid-cols-[5.25rem_minmax(0,1fr)]`}>
      <label htmlFor={id} className="text-muted-foreground">
        {label}
      </label>
      <Select id={id} value={value} onChange={({ target }) => onChange(target.value as T)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {names[option]}
          </option>
        ))}
      </Select>
    </div>
  );
}

function Row({
  gesture,
  state,
  seen,
  open,
  onOpen,
}: {
  gesture: Gesture;
  state: EngineState;
  seen: boolean;
  open: boolean;
  onOpen: (open: boolean) => void;
}) {
  const id = useId();
  const { reactions } = state.gestures;
  const reaction = reactions[gesture];
  const name = NAMES[gesture];
  const change = (next: Partial<Reaction>) =>
    engine.setGestures({ reactions: { ...reactions, [gesture]: { ...reaction, ...next } } });
  return (
    <li>
      <div
        data-seen={seen}
        className="flex items-center rounded-md transition-colors duration-200 data-[seen=true]:bg-accent"
      >
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => onOpen(!open)}
          className="focus-ring min-h-13 min-w-0 grow cursor-pointer rounded-md px-2 py-1.5 text-left"
        >
          <span
            className={cn(
              'block',
              (open || seen) && 'font-semibold',
              !reaction.enabled && 'text-muted-foreground',
            )}
          >
            {name}
          </span>
          <span className="block text-sm text-muted-foreground">{summary(reaction)}</span>
        </button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Testar ${name}`}
          title="Testar"
          disabled={state.gestureStatus !== 'ready'}
          onClick={() => engine.send({ type: 'try-gesture', gesture })}
        >
          <Play aria-hidden />
        </Button>
        <Switch
          aria-label={name}
          checked={reaction.enabled}
          onCheckedChange={(enabled) => change({ enabled })}
        />
      </div>
      <div id={id} hidden={!open} className="px-2 pb-2">
        <Choice
          label="Efeito"
          value={reaction.effect}
          options={EFFECTS}
          names={EFFECT_NAMES}
          onChange={(effect) => change({ effect })}
        />
        <Choice
          label="Som"
          value={reaction.sound}
          options={SOUNDS}
          names={SOUND_NAMES}
          onChange={(sound) => change({ sound })}
        />
      </div>
    </li>
  );
}

/** Turns gestures on and chooses what each one does. The one just made lights up. */
export function Gestures({ state }: { state: EngineState }) {
  const [open, setOpen] = useState<Gesture | null>(null);
  const seen = useSeen(state);
  const { enabled, volume } = state.gestures;
  const text = `${volume}%`;
  return (
    <Group title="Gestos" action={<MainSwitch enabled={enabled} />}>
      {enabled ? (
        <>
          <Status state={state} />
          <ul aria-label="Gestos" className="mt-1">
            {GESTURES.map((gesture) => (
              <Row
                key={gesture}
                gesture={gesture}
                state={state}
                seen={seen === gesture}
                open={open === gesture}
                onOpen={(next) => setOpen(next ? gesture : null)}
              />
            ))}
          </ul>
          <div className={`${rowClass} grid-cols-[5.25rem_minmax(0,1fr)_3rem]`}>
            <span className="text-muted-foreground" aria-hidden>
              Volume
            </span>
            <Slider
              aria-label="Volume dos sons"
              aria-valuetext={text}
              step={5}
              value={[volume]}
              onValueChange={([next]) => next !== undefined && engine.setGestures({ volume: next })}
            />
            <span className="text-right text-muted-foreground tabular-nums">{text}</span>
          </div>
          <p className="text-sm text-pretty text-muted-foreground">
            Só você ouve os sons. As mãos são reconhecidas neste computador.
          </p>
        </>
      ) : (
        <p className="text-sm text-pretty text-muted-foreground">
          Faça um gesto para a câmera e um efeito aparece no vídeo.
        </p>
      )}
    </Group>
  );
}

/** Enough for a call: on or off, and why it is not working. */
export function GestureSwitch({ state }: { state: EngineState }) {
  const { enabled } = state.gestures;
  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className="text-sm text-muted-foreground">Gestos</h2>
        <MainSwitch enabled={enabled} />
      </div>
      {enabled && <Status state={state} />}
    </section>
  );
}
