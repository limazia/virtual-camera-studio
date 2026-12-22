import { useState } from 'react';
import { Notices, StartButton, Stats } from '@/src/ui/controls';
import { FramingSurface } from '@/src/ui/framing';
import { useEngine, useHash } from '@/src/ui/hooks';
import { Inspector } from '@/src/ui/inspector';
import { LayerEditor } from '@/src/ui/layer-editor';
import { Layers } from '@/src/ui/layers';
import { SOURCES, WEBCAM_REQUEST } from '@/src/ui/messages';
import { SettingsDialog } from '@/src/ui/settings-dialog';
import { SourceControls } from '@/src/ui/source-controls';
import { Stage } from '@/src/ui/stage';
import { ThemeButton } from '@/src/ui/theme-button';
import { useSourceActions } from '@/src/ui/use-source-actions';
import { useTheme } from '@/src/ui/use-theme';

const PREVIEW_WIDTH = 1280;

/**
 * The adjustments sit beside the preview, so their effect is always in view. On a phone-sized
 * page the preview sticks to the top for the same reason.
 */
export function Studio() {
  const view = useEngine();
  const { state } = view;
  const sources = useSourceActions(state);
  const { theme, dark, choose } = useTheme();
  const [layer, setLayer] = useState<string | null>(null);
  const webcamAsked = useHash() === WEBCAM_REQUEST && sources.webcams.length === 0;

  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr]">
      <header className="flex items-center gap-1 border-b bg-card py-2 pr-2 pl-4">
        <h1 className="mr-auto text-lg font-semibold">Virtual Camera Studio</h1>
        <ThemeButton dark={dark} onChoose={choose} />
        <SettingsDialog theme={theme} onTheme={choose} savedImage={state?.savedImage ?? null} />
      </header>
      <div className="flex flex-col max-sm:[reading-flow:flex-visual] sm:grid sm:grid-cols-[88px_minmax(0,1fr)] sm:content-start wide:grid-cols-[88px_minmax(0,1fr)_312px] wide:content-stretch">
        <nav
          aria-label="Fontes"
          className="grid content-start gap-1 bg-card p-2 max-sm:order-1 max-sm:grid-cols-4 max-sm:border-t sm:border-r"
        >
          {SOURCES.map(({ kind, name, short, icon: Icon }) => (
            <button
              key={kind}
              type="button"
              data-source={kind}
              title={short && name}
              aria-label={short && name}
              aria-pressed={state?.source?.kind === kind}
              aria-busy={state?.opening === kind}
              disabled={!state}
              onClick={() => sources.choose(kind)}
              className="focus-ring flex min-h-15 cursor-pointer flex-col items-center justify-center gap-1 rounded-md text-sm text-muted-foreground disabled:cursor-default disabled:opacity-50 can-hover:hover:bg-accent aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-foreground"
            >
              <Icon aria-hidden className="size-[18px] shrink-0" />
              {short ?? name}
            </button>
          ))}
          {sources.inputs}
        </nav>
        <main className="flex min-w-0 flex-col gap-3 max-sm:contents sm:p-4 wide:p-6">
          <Stage
            view={view}
            previewWidth={PREVIEW_WIDTH}
            onChoose={sources.choose}
            editor={
              state && (
                <LayerEditor
                  overlays={state.overlays}
                  output={state.output}
                  selected={layer}
                  onSelect={setLayer}
                >
                  <FramingSurface state={state} onStart={() => setLayer(null)} />
                </LayerEditor>
              )
            }
            className="max-sm:sticky max-sm:top-0 max-sm:z-10 max-sm:rounded-none max-sm:border-x-0 max-sm:border-t-0"
          />
          <div className="flex flex-col gap-3 max-sm:p-4">
            <div className="flex flex-wrap items-start gap-2">
              {state && (
                <SourceControls
                  state={state}
                  webcams={sources.webcams}
                  onWebcam={sources.chooseWebcam}
                  onChoose={sources.choose}
                />
              )}
              <StartButton state={state} className="max-sm:w-full" />
            </div>
            <Notices
              view={view}
              messages={[
                sources.notice,
                webcamAsked ? 'Para usar a webcam, clique em Webcam e permita o acesso.' : null,
              ]}
            />
            <Stats state={state} />
          </div>
        </main>
        <aside
          aria-label="Ajustes"
          className="flex flex-col gap-3 bg-card px-4 pt-2 pb-4 max-wide:border-t max-sm:order-2 sm:max-wide:col-span-2 sm:max-wide:grid sm:max-wide:grid-cols-2 sm:max-wide:gap-8 wide:border-l"
        >
          {state && <Layers state={state} selected={layer} onSelect={setLayer} />}
          {state && <Inspector state={state} />}
        </aside>
      </div>
    </div>
  );
}
