import { ExternalLink } from 'lucide-react';
import { useId } from 'react';
import { browser } from 'wxt/browser';
import type { SourceKind } from '@/src/shared/source';
import { Notices, StartButton, Stats } from '@/src/ui/controls';
import { GestureSwitch } from '@/src/ui/gestures';
import { useEngine } from '@/src/ui/hooks';
import { LayerSwitches } from '@/src/ui/layers';
import { SOURCES, WEBCAM_REQUEST } from '@/src/ui/messages';
import { Button } from '@/src/ui/primitives/button';
import { Select } from '@/src/ui/primitives/select';
import { SettingsDialog } from '@/src/ui/settings-dialog';
import { SourceControls } from '@/src/ui/source-controls';
import { Stage } from '@/src/ui/stage';
import { useSourceActions } from '@/src/ui/use-source-actions';
import { useTheme } from '@/src/ui/use-theme';

const PREVIEW_WIDTH = 640;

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
  // Chrome does not show the camera prompt in a side panel, so permission is given in the studio.
  const sources = useSourceActions(state, () => void openStudio(WEBCAM_REQUEST));
  const { theme, choose } = useTheme();
  const id = useId();
  const kind = state?.source?.kind;

  return (
    <div className="flex min-h-dvh flex-col bg-card">
      <header className="flex items-center border-b py-2 pr-2 pl-4">
        <h1 className="mr-auto text-lg font-semibold">Câmera virtual</h1>
        <SettingsDialog theme={theme} onTheme={choose} savedImage={state?.savedImage ?? null} />
      </header>
      <main className="flex flex-col gap-4 p-4">
        <Stage view={view} previewWidth={PREVIEW_WIDTH} onChoose={sources.choose} />
        <StartButton state={state} className="w-full" />
        <Notices view={view} messages={[sources.notice]} />
        <div>
          <label htmlFor={id} className="mb-1 block text-sm text-muted-foreground">
            Fonte
          </label>
          <Select
            id={id}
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
          </Select>
          {sources.inputs}
        </div>
        {state && (
          <div className="flex">
            <SourceControls
              state={state}
              webcams={sources.webcams}
              onWebcam={sources.chooseWebcam}
              onChoose={sources.choose}
            />
          </div>
        )}
        {state && <LayerSwitches overlays={state.overlays} />}
        {state && <GestureSwitch state={state} />}
        <Button onClick={() => void openStudio()}>
          <ExternalLink aria-hidden />
          Abrir estúdio
        </Button>
        <Stats state={state} />
      </main>
    </div>
  );
}
