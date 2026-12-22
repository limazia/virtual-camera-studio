import { ArrowDown, ArrowUp, Eye, EyeOff, Image, Plus, Trash2, Type } from 'lucide-react';
import { useRef, useState } from 'react';
import type { EngineState } from '../messaging/studio-protocol';
import {
  MAX_OVERLAYS,
  OVERLAY_OPACITY,
  OVERLAY_SIZE,
  type Overlay,
  type TextOverlay,
} from '../shared/overlay';
import { MAX_TEXT_LENGTH } from '../shared/source';
import { Group, rowClass } from './group';
import {
  addImage,
  addText,
  changeLayer,
  layerName,
  removeLayer,
  restackLayer,
} from './layer-actions';
import { Button } from './primitives/button';
import { ColorField, fieldClass } from './primitives/field';
import { Slider } from './primitives/slider';

function VisibilityButton({ overlay }: { overlay: Overlay }) {
  const { id, visible } = overlay;
  const Icon = visible ? Eye : EyeOff;
  const label = `${visible ? 'Esconder' : 'Mostrar'} ${layerName(overlay)}`;
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={visible ? 'Esconder' : 'Mostrar'}
      onClick={() => changeLayer(id, { visible: !visible })}
    >
      <Icon aria-hidden />
    </Button>
  );
}

function Amount({
  label,
  value,
  range,
  onChange,
}: {
  label: string;
  value: number;
  range: { min: number; max: number };
  onChange: (value: number) => void;
}) {
  const text = `${Math.round(value)}%`;
  return (
    <div className={`${rowClass} grid-cols-[5.25rem_minmax(0,1fr)_3rem]`}>
      <span className="text-muted-foreground" aria-hidden>
        {label}
      </span>
      <Slider
        aria-label={`${label} da camada`}
        aria-valuetext={text}
        {...range}
        value={[value]}
        onValueChange={([next]) => next !== undefined && onChange(next)}
      />
      <span className="text-right text-muted-foreground tabular-nums">{text}</span>
    </div>
  );
}

function TextFields({ overlay }: { overlay: TextOverlay }) {
  // Typing must not wait for the engine to echo each letter.
  const [text, setText] = useState(overlay.text);
  const { id, color, background } = overlay;
  const lastBackground = useRef(background ?? '#16181b');
  if (background) lastBackground.current = background;
  return (
    <>
      <input
        aria-label="Texto da camada"
        placeholder="Texto"
        className={fieldClass}
        maxLength={MAX_TEXT_LENGTH}
        value={text}
        onChange={({ target }) => {
          setText(target.value);
          changeLayer(id, { text: target.value });
        }}
      />
      <div className="mt-2 flex gap-2">
        <ColorField
          label="Cor da letra"
          value={color}
          onChange={(next) => changeLayer(id, { color: next })}
        />
        <Button
          className="grow"
          aria-pressed={background !== null}
          onClick={() =>
            changeLayer(id, { background: background ? null : lastBackground.current })
          }
        >
          Fundo
        </Button>
        {background && (
          <ColorField
            label="Cor atrás da letra"
            value={background}
            onChange={(next) => changeLayer(id, { background: next })}
          />
        )}
      </div>
    </>
  );
}

function Details({ overlay, overlays }: { overlay: Overlay; overlays: Overlay[] }) {
  const { id } = overlay;
  return (
    <section aria-label={`Ajustes de ${layerName(overlay)}`} className="mt-2 border-t pt-3">
      {overlay.kind === 'text' && <TextFields key={id} overlay={overlay} />}
      <Amount
        label="Tamanho"
        value={overlay.size}
        range={OVERLAY_SIZE}
        onChange={(size) => changeLayer(id, { size })}
      />
      <Amount
        label="Opacidade"
        value={overlay.opacity}
        range={OVERLAY_OPACITY}
        onChange={(opacity) => changeLayer(id, { opacity })}
      />
      {overlays.length > 1 && (
        <div className={`${rowClass} grid-cols-[minmax(0,1fr)_auto_auto]`}>
          <span className="text-muted-foreground">Ordem</span>
          <Button
            size="icon"
            aria-label="Trazer para a frente"
            title="Trazer para a frente"
            disabled={overlays.at(-1)?.id === id}
            onClick={() => restackLayer(id, 1)}
          >
            <ArrowUp aria-hidden />
          </Button>
          <Button
            size="icon"
            aria-label="Enviar para trás"
            title="Enviar para trás"
            disabled={overlays[0]?.id === id}
            onClick={() => restackLayer(id, -1)}
          >
            <ArrowDown aria-hidden />
          </Button>
        </div>
      )}
    </section>
  );
}

/** Adds, lists and adjusts what is drawn over the source. */
export function Layers({
  state: { overlays, missingOverlays },
  selected,
  onSelect,
}: {
  state: EngineState;
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const [notice, setNotice] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const full = overlays.length >= MAX_OVERLAYS;
  const current = overlays.find(({ id }) => id === selected);

  const pick = async (picked: File) => {
    setNotice(null);
    const result = await addImage(picked);
    if ('problem' in result) setNotice(result.problem);
    else onSelect(result.id);
  };

  return (
    <Group title="Camadas">
      <div className="flex gap-2">
        <Button
          ref={first}
          className="grow px-2"
          aria-label="Adicionar texto"
          disabled={full}
          onClick={() => onSelect(addText())}
        >
          <Plus aria-hidden />
          Texto
        </Button>
        <Button
          className="grow px-2"
          aria-label="Adicionar imagem ou GIF"
          disabled={full}
          onClick={() => file.current?.click()}
        >
          <Plus aria-hidden />
          Imagem ou GIF
        </Button>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          data-file="layer"
          onChange={({ currentTarget }) => {
            const picked = currentTarget.files?.[0];
            // Lets the same file be chosen again.
            currentTarget.value = '';
            if (picked) void pick(picked);
          }}
        />
      </div>
      <p role="status" className="mt-2 rounded-md bg-accent px-3 py-2 empty:hidden">
        {notice}
      </p>
      {overlays.length === 0 && (
        <p className="mt-2 text-sm text-pretty text-muted-foreground">
          Coloque um texto, imagem ou GIF por cima da câmera e arraste no preview.
        </p>
      )}
      <ul aria-label="Camadas" className="mt-2 flex flex-col gap-1 empty:hidden">
        {overlays.toReversed().map((overlay) => {
          const { id, kind } = overlay;
          const Icon = kind === 'text' ? Type : Image;
          return (
            <li key={id} className="flex items-center gap-2">
              <VisibilityButton overlay={overlay} />
              <Button
                variant="ghost"
                className="min-w-0 shrink grow justify-start px-2 font-normal aria-pressed:font-semibold"
                aria-pressed={id === selected}
                onClick={() => onSelect(id === selected ? null : id)}
              >
                <Icon aria-hidden />
                <span className="truncate">{layerName(overlay)}</span>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Apagar ${layerName(overlay)}`}
                title="Apagar"
                onClick={() => {
                  removeLayer(id);
                  first.current?.focus();
                }}
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          );
        })}
      </ul>
      {missingOverlays.length > 0 && (
        <p className="mt-2 rounded-md bg-accent px-3 py-2">
          O arquivo de uma camada não está mais no computador. Apague a camada e adicione de novo:{' '}
          {overlays
            .filter(({ id }) => missingOverlays.includes(id))
            .map(layerName)
            .join(', ')}
          .
        </p>
      )}
      {current && <Details overlay={current} overlays={overlays} />}
    </Group>
  );
}

/** Enough for a call: turns layers on and off. */
export function LayerSwitches({ overlays }: { overlays: Overlay[] }) {
  if (overlays.length === 0) return null;
  return (
    <section>
      <h2 className="mb-1 text-sm text-muted-foreground">Camadas</h2>
      <ul aria-label="Camadas">
        {overlays.toReversed().map((overlay) => (
          <li key={overlay.id} className="flex items-center gap-2">
            <VisibilityButton overlay={overlay} />
            <span className={overlay.visible ? 'truncate' : 'truncate text-muted-foreground'}>
              {layerName(overlay)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
