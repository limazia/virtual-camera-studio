import { useId } from 'react';
import type { EngineState } from '../messaging/studio-protocol';
import {
  DEFAULT_FRAMING,
  DEFAULT_IMAGE,
  FRAME_RATES,
  framingOf,
  isFramed,
  RATIOS,
  RESOLUTIONS,
  type StudioSettings,
  ZOOM,
} from '../shared/settings';
import { engine } from './engine-store';
import { setFraming } from './framing';
import { Group, rowClass } from './group';
import { Button } from './primitives/button';
import { Slider } from './primitives/slider';
import { ToggleGroup, ToggleGroupItem } from './primitives/toggle-group';

function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; name: string }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className={`${rowClass} grid-cols-[5.25rem_minmax(0,1fr)] py-0.5`}>
      <span id={id} className="text-muted-foreground">
        {label}
      </span>
      <ToggleGroup
        aria-labelledby={id}
        value={String(value)}
        onValueChange={(next) => {
          const option = options.find((candidate) => String(candidate.value) === next);
          if (option) onChange(option.value);
        }}
      >
        {options.map((option) => (
          <ToggleGroupItem key={option.value} value={String(option.value)}>
            {option.name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

const signed = new Intl.NumberFormat('pt-BR', { signDisplay: 'exceptZero' });
/** Settings are percentages. People see how far they are from the original picture. */
const NEUTRAL = 100;

function Adjustment({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const offset = value - NEUTRAL;
  const text = signed.format(offset);
  return (
    <div className={`${rowClass} grid-cols-[5.25rem_minmax(0,1fr)_3rem]`}>
      <span className="text-muted-foreground" aria-hidden>
        {label}
      </span>
      <Slider
        aria-label={label}
        aria-valuetext={text}
        min={-NEUTRAL}
        max={NEUTRAL}
        step={5}
        value={[offset]}
        onValueChange={([next]) => next !== undefined && onChange(next + NEUTRAL)}
      />
      <button
        type="button"
        title="Voltar ao original"
        aria-label={`${label}: voltar ao original`}
        data-changed={offset !== 0}
        onClick={() => onChange(NEUTRAL)}
        className="focus-ring min-h-11 cursor-pointer rounded-sm text-right text-muted-foreground tabular-nums data-[changed=true]:font-semibold data-[changed=true]:text-foreground"
      >
        {text}
      </button>
    </div>
  );
}

function Zoom({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const text = `${value}%`;
  return (
    <div className={`${rowClass} grid-cols-[5.25rem_minmax(0,1fr)_3rem]`}>
      <span className="text-muted-foreground" aria-hidden>
        Zoom
      </span>
      <Slider
        aria-label="Zoom"
        aria-valuetext={text}
        {...ZOOM}
        step={5}
        value={[value]}
        onValueChange={([next]) => next !== undefined && onChange(next)}
      />
      <span className="text-right text-muted-foreground tabular-nums">{text}</span>
    </div>
  );
}

const named = <T extends string | number>(values: readonly T[], suffix = '') =>
  values.map((value) => ({ value, name: `${value}${suffix}` }));

const isDefault = (settings: StudioSettings) =>
  Object.entries(DEFAULT_IMAGE).every(
    ([key, value]) => settings[key as keyof typeof DEFAULT_IMAGE] === value,
  );

export function Inspector({ state }: { state: EngineState }) {
  const { settings, source } = state;
  const kind = source?.kind;
  const framing = framingOf(settings, kind);
  const centred = JSON.stringify(framing) === JSON.stringify(DEFAULT_FRAMING);
  const set = (change: Partial<StudioSettings>) => engine.setSettings(change);

  return (
    <>
      <Group
        title="Imagem"
        action={
          <Button
            variant="ghost"
            className="-mr-4"
            disabled={isDefault(settings) && centred}
            onClick={() => {
              setFraming(state, DEFAULT_FRAMING);
              set(DEFAULT_IMAGE);
            }}
          >
            Restaurar
          </Button>
        }
      >
        {isFramed(kind) && (
          <Zoom value={framing.zoom} onChange={(zoom) => setFraming(state, { zoom })} />
        )}
        <Adjustment
          label="Brilho"
          value={settings.brightness}
          onChange={(brightness) => set({ brightness })}
        />
        <Adjustment
          label="Contraste"
          value={settings.contrast}
          onChange={(contrast) => set({ contrast })}
        />
        <Adjustment
          label="Saturação"
          value={settings.saturation}
          onChange={(saturation) => set({ saturation })}
        />
      </Group>
      <Group title="Saída">
        <Choice
          label="Resolução"
          value={settings.resolution}
          options={named(RESOLUTIONS, 'p')}
          onChange={(resolution) => set({ resolution })}
        />
        <Choice
          label="Quadros/s"
          value={settings.frameRate}
          options={named(FRAME_RATES)}
          onChange={(frameRate) => set({ frameRate })}
        />
        <Choice
          label="Proporção"
          value={settings.ratio}
          options={named(Object.keys(RATIOS) as StudioSettings['ratio'][])}
          onChange={(ratio) => set({ ratio })}
        />
        <Choice
          label="Encaixe"
          value={settings.fit}
          options={[
            { value: 'cover', name: 'Preencher' },
            { value: 'contain', name: 'Ajustar' },
          ]}
          onChange={(fit) => set({ fit })}
        />
      </Group>
    </>
  );
}
