import { useState } from 'react';
import { Notices, PlaybackBar, StartButton, Stats } from '@/src/ui/controls';
import { useEngine, useHash, useSiteAccess } from '@/src/ui/hooks';
import { Inspector } from '@/src/ui/inspector';
import { SOURCES, WEBCAM_REQUEST } from '@/src/ui/messages';
import { SettingsDialog } from '@/src/ui/settings-dialog';
import { SitesDialog } from '@/src/ui/sites-dialog';
import { Stage } from '@/src/ui/stage';
import { ThemeButton } from '@/src/ui/theme-button';
import { useSourceActions } from '@/src/ui/use-source-actions';
import { useTheme } from '@/src/ui/use-theme';

const PREVIEW_WIDTH = 1280;

export function Studio() {
  const view = useEngine();
  const { state } = view;
  const access = useSiteAccess();
  const [sitesOpen, setSitesOpen] = useState(false);
  const sources = useSourceActions(state);
  const { theme, dark, choose } = useTheme();
  const webcamAsked = useHash() === WEBCAM_REQUEST && sources.webcams.length === 0;

  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr]">
      <header className="flex items-center gap-3 border-b bg-card px-4 py-2">
        <h1 className="mr-auto text-lg font-semibold">Virtual Camera Studio</h1>
        <SitesDialog access={access} open={sitesOpen} onOpenChange={setSitesOpen} />
        <ThemeButton dark={dark} onChoose={choose} />
        <SettingsDialog theme={theme} onTheme={choose} />
      </header>
      <div className="flex flex-col max-md:[reading-flow:flex-visual] md:grid md:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[224px_minmax(0,1fr)_304px]">
        <nav
          aria-label="Fontes"
          className="flex flex-col gap-2 bg-card p-4 max-md:order-1 max-md:border-t md:border-r"
        >
          <h2 className="font-semibold">Fonte</h2>
          <div className="grid gap-1 max-md:grid-cols-2">
            {SOURCES.map(({ kind, name, icon: Icon }) => (
              <button
                key={kind}
                type="button"
                data-source={kind}
                aria-pressed={state?.source?.kind === kind}
                aria-busy={state?.opening === kind}
                disabled={!state}
                onClick={() => sources.choose(kind)}
                className="focus-ring flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-left disabled:cursor-default disabled:opacity-50 can-hover:hover:bg-accent aria-pressed:bg-accent aria-pressed:font-semibold"
              >
                <Icon aria-hidden className="size-[18px] shrink-0" />
                {name}
              </button>
            ))}
          </div>
          {sources.inputs}
        </nav>
        <main className="flex min-w-0 flex-col gap-4 p-4 md:p-6">
          <Stage view={view} previewWidth={PREVIEW_WIDTH} onChoose={sources.choose} />
          <div className="flex flex-wrap items-center gap-2">
            <PlaybackBar state={state} />
            <StartButton
              state={state}
              access={access}
              onSites={() => setSitesOpen(true)}
              className="ml-auto max-md:ml-0 max-md:w-full"
            />
          </div>
          <Notices
            view={view}
            messages={[
              access.notice,
              sources.notice,
              webcamAsked ? 'Para usar a webcam, clique em Webcam e permita o acesso.' : null,
            ]}
          />
          <Stats state={state} />
        </main>
        <aside
          aria-label="Ajustes"
          className="flex flex-col gap-6 bg-card p-4 max-md:order-2 max-xl:border-t md:max-xl:col-span-2 md:max-xl:grid md:max-xl:grid-cols-2 xl:border-l"
        >
          {state && (
            <Inspector state={state} webcams={sources.webcams} onWebcam={sources.chooseWebcam} />
          )}
        </aside>
      </div>
    </div>
  );
}
