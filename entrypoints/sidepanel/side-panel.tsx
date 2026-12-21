import { ExternalLink } from 'lucide-react';
import { useId, useState } from 'react';
import { browser } from 'wxt/browser';
import type { SourceKind } from '@/src/shared/source';
import { MirrorButton, Notices, PlaybackBar, StartButton, Stats } from '@/src/ui/controls';
import { useEngine, useSiteAccess } from '@/src/ui/hooks';
import { SOURCES, WEBCAM_REQUEST } from '@/src/ui/messages';
import { Button } from '@/src/ui/primitives/button';
import { fieldClass } from '@/src/ui/primitives/field';
import { SitesDialog } from '@/src/ui/sites-dialog';
import { Stage } from '@/src/ui/stage';
import { ThemeButton } from '@/src/ui/theme-button';
import { useSourceActions } from '@/src/ui/use-source-actions';
import { useTheme } from '@/src/ui/use-theme';

const PREVIEW_WIDTH = 640;

/** A list cannot choose its current item again, which these sources need. */
const REPICK: Partial<Record<SourceKind, string>> = {
  video: 'Escolher outro vídeo',
  image: 'Escolher outra imagem',
  screen: 'Escolher outra tela',
  window: 'Escolher outra janela',
};

/** Reuses the studio tab when there is one. */
async function openStudio(request = ''): Promise<void> {
  const url = browser.runtime.getURL('/studio.html');
  const contexts = await browser.runtime.getContexts({ contextTypes: ['TAB'] });
  const open = contexts.find(({ documentUrl }) => documentUrl?.split('#')[0] === url);
  if (open) {
    // Changing only the part after "#" keeps the page as it is.
    await browser.tabs.update(open.tabId, {
      active: true,
      ...(request ? { url: url + request } : {}),
    });
    await browser.windows.update(open.windowId, { focused: true });
  } else await browser.tabs.create({ url: url + request });
}

export function SidePanel() {
  const view = useEngine();
  const { state } = view;
  const access = useSiteAccess();
  const [sitesOpen, setSitesOpen] = useState(false);
  // Chrome does not show the camera prompt in a side panel, so permission is given in the studio.
  const sources = useSourceActions(state, () => void openStudio(WEBCAM_REQUEST));
  const { dark, choose } = useTheme();
  const id = useId();
  const kind = state?.source?.kind;

  return (
    <div className="flex min-h-dvh flex-col bg-card">
      <header className="flex items-center border-b px-4 py-2">
        <h1 className="mr-auto text-lg font-semibold">Câmera virtual</h1>
        <SitesDialog access={access} open={sitesOpen} onOpenChange={setSitesOpen} />
        <ThemeButton dark={dark} onChoose={choose} />
      </header>
      <main className="flex flex-col gap-4 p-4">
        <Stage view={view} previewWidth={PREVIEW_WIDTH} onChoose={sources.choose} />
        <StartButton
          state={state}
          access={access}
          onSites={() => setSitesOpen(true)}
          className="w-full"
        />
        <Notices view={view} messages={[access.notice, sources.notice]} />
        <div className="flex flex-wrap gap-2 empty:hidden">
          <PlaybackBar state={state} />
        </div>
        <div>
          <label htmlFor={id} className="mb-1 block text-sm text-muted-foreground">
            Fonte
          </label>
          <select
            id={id}
            className={fieldClass}
            disabled={!state}
            value={kind ?? ''}
            onChange={(event) => sources.choose(event.target.value as SourceKind)}
          >
            <option value="" disabled>
              Escolha uma fonte
            </option>
            {SOURCES.map((source) => (
              <option key={source.kind} value={source.kind}>
                {source.name}
              </option>
            ))}
          </select>
          {sources.inputs}
          {kind && REPICK[kind] && (
            <Button className="mt-2 w-full" onClick={() => sources.choose(kind)}>
              {REPICK[kind]}
            </Button>
          )}
        </div>
        <div className="flex flex-wrap justify-between gap-2">
          <MirrorButton state={state} />
          <Button onClick={() => void openStudio()}>
            <ExternalLink aria-hidden />
            Abrir estúdio
          </Button>
        </div>
        <Stats state={state} />
      </main>
    </div>
  );
}
