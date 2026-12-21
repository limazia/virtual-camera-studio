import { RotateCw } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import type { EngineState } from '../messaging/studio-protocol';
import {
  DEFAULT_IMAGE,
  FRAME_RATES,
  RATIOS,
  RESOLUTIONS,
  ROTATIONS,
  type StudioSettings,
} from '../shared/settings';
import { MAX_TEXT_LENGTH, type TextSource } from '../shared/source';
import { MirrorButton } from './controls';
import { engine } from './engine-store';
import { Button } from './primitives/button';
import { fieldClass } from './primitives/field';
import { Slider } from './primitives/slider';
import { ToggleGroup, ToggleGroupItem } from './primitives/toggle-group';

const labelClass = 'mb-1 flex justify-between text-sm text-muted-foreground tabular-nums';

function Group({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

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
    <div>
      <div id={id} className={labelClass}>
        {label}
      </div>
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

function Adjustment({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className={labelClass} aria-hidden>
        <span>{label}</span>
        <span>{value}%</span>
      </div>
      <Slider
        aria-label={label}
        aria-valuetext={`${value}%`}
        min={0}
        max={200}
        step={5}
        value={[value]}
        onValueChange={([next]) => next !== undefined && onChange(next)}
      />
    </div>
  );
}

function TextGroup({ source }: { source: TextSource }) {
  // Typing must not wait for the engine to echo each letter.
  const [draft, setDraft] = useState(source);
  const id = useId();
  const change = (part: Partial<TextSource>) => {
    const next = { ...draft, ...part };
    setDraft(next);
    engine.setSource(next);
  };
  const color = (label: string, key: 'color' | 'background') => (
    <label className="flex items-center gap-2 text-sm text-muted-foreground">
      {label}
      <input
        type="color"
        value={draft[key]}
        onChange={(event) => change({ [key]: event.target.value })}
        className="focus-ring size-11 cursor-pointer rounded-md border border-input bg-card p-1"
      />
    </label>
  );
  return (
    <Group title="Texto">
      <div>
        <label htmlFor={id} className={labelClass}>
          Mensagem
        </label>
        <input
          id={id}
          className={fieldClass}
          maxLength={MAX_TEXT_LENGTH}
          value={draft.text}
          onChange={(event) => change({ text: event.target.value })}
        />
      </div>
      <div className="flex gap-6">
        {color('Texto', 'color')}
        {color('Fundo', 'background')}
      </div>
    </Group>
  );
}

const named = <T extends string | number>(values: readonly T[], suffix = '') =>
  values.map((value) => ({ value, name: `${value}${suffix}` }));

export function Inspector({
  state,
  webcams,
  onWebcam,
}: {
  state: EngineState;
  webcams: MediaDeviceInfo[];
  onWebcam: (deviceId: string) => void;
}) {
  const { settings, source } = state;
  const set = (change: Partial<StudioSettings>) => engine.setSettings(change);
  const id = useId();

  return (
    <>
      {source?.kind === 'webcam' && webcams.length > 0 && (
        <Group title="Webcam">
          <div>
            <label htmlFor={id} className={labelClass}>
              Dispositivo
            </label>
            <select
              id={id}
              className={fieldClass}
              value={source.deviceId}
              onChange={(event) => onWebcam(event.target.value)}
            >
              {webcams.every(({ deviceId }) => deviceId !== source.deviceId) && (
                <option value={source.deviceId}>Webcam desconectada</option>
              )}
              {webcams.map(({ deviceId, label }) => (
                <option key={deviceId} value={deviceId}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </Group>
      )}
      {source?.kind === 'text' && <TextGroup source={source} />}
      <Group title="Saída">
        <Choice
          label="Resolução"
          value={settings.resolution}
          options={named(RESOLUTIONS, 'p')}
          onChange={(resolution) => set({ resolution })}
        />
        <Choice
          label="Quadros por segundo"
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
      <Group
        title="Imagem"
        action={
          <Button variant="ghost" className="-mr-4" onClick={() => set(DEFAULT_IMAGE)}>
            Restaurar
          </Button>
        }
      >
        <div className="flex flex-wrap gap-3">
          <MirrorButton state={state} />
          <Button
            onClick={() => {
              const next = (ROTATIONS.indexOf(settings.rotation) + 1) % ROTATIONS.length;
              set({ rotation: ROTATIONS[next] ?? 0 });
            }}
          >
            <RotateCw aria-hidden />
            Girar {settings.rotation}°
          </Button>
        </div>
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
    </>
  );
}
