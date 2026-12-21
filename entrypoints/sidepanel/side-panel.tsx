import { ExternalLink } from 'lucide-react';
import { useId } from 'react';
import { browser } from 'wxt/browser';
import type { SourceKind } from '@/src/shared/source';
import { MirrorButton, Notices, PlaybackBar, StartButton, Stats } from '@/src/ui/controls';
import { useEngine, useSiteAccess } from '@/src/ui/hooks';
import { SOURCES } from '@/src/ui/messages';
import { Button } from '@/src/ui/primitives/button';
import { fieldClass } from '@/src/ui/primitives/field';
import { Stage } from '@/src/ui/stage';
import { ThemeButton } from '@/src/ui/theme-button';
import { useSourceActions } from '@/src/ui/use-source-actions';
import { useTheme } from '@/src/ui/use-theme';

const PREVIEW_WIDTH = 640;

/** Reuses the studio tab when there is one. */
async function openStudio(): Promise<void> {
  const url = browser.runtime.getURL('/studio.html');
  const contexts = await browser.runtime.getContexts({ contextTypes: ['TAB'] });
  const open = contexts.find(({ documentUrl }) => documentUrl === url);
  if (open) {
    await browser.tabs.update(open.tabId, { active: true });
    await browser.windows.update(open.windowId, { focused: true });
  } else await browser.tabs.create({ url });
}

export function SidePanel() {
  const view = useEngine();
  const { state } = view;
  const access = useSiteAccess();
  // Chrome does not show the camera prompt in a side panel, so permission is given in the studio.
  const sources = useSourceActions(state, () => void openStudio());
  const { dark, choose } = useTheme();
  const id = useId();

  return (
    <div className="flex min-h-dvh flex-col bg-card">
      <header className="flex items-center border-b px-4 py-2">
        <h1 className="mr-auto text-lg font-semibold">Câmera virtual</h1>
        <ThemeButton dark={dark} onChoose={choose} />
      </header>
      <main className="flex flex-col gap-4 p-4">
        <Stage view={view} previewWidth={PREVIEW_WIDTH} onChoose={sources.choose} />
        <StartButton state={state} access={access} className="w-full" />
        <Notices state={state} messages={[access.notice, sources.notice]} />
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
            value={state?.source?.kind ?? ''}
            onChange={(event) => sources.choose(event.target.value as SourceKind)}
          >
            <option value="" disabled>
              Escolha uma fonte
            </option>
            {SOURCES.map(({ kind, name }) => (
              <option key={kind} value={kind}>
                {name}
              </option>
            ))}
          </select>
          {sources.inputs}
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
