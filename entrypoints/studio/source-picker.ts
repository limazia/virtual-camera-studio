import { browser } from 'wxt/browser';
import { type Source, sourceSchema } from '@/src/messaging/studio-protocol';

const STORED = 'source';
const PATTERN = 'pattern';

/** Lists webcams once allowed, remembers the choice and reports it. */
export async function setUpSourcePicker(
  select: HTMLSelectElement,
  allow: HTMLButtonElement,
  current: Source | null,
  onPick: (source: Source) => void,
  onDenied: () => void,
): Promise<void> {
  const toSource = (value: string): Source =>
    value === PATTERN ? { kind: 'pattern' } : { kind: 'webcam', deviceId: value };
  const toValue = (source: Source) => (source.kind === 'pattern' ? PATTERN : source.deviceId);

  const pick = async (source: Source) => {
    onPick(source);
    await browser.storage.local.set({ [STORED]: source });
  };

  const list = async (): Promise<string[]> => {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const webcams = devices.filter(({ kind, label }) => kind === 'videoinput' && label !== '');
    const selected = select.value;
    select.replaceChildren(
      new Option('Escolha uma fonte', ''),
      ...webcams.map(({ label, deviceId }) => new Option(label, deviceId)),
      new Option('Padrão de teste', PATTERN),
    );
    (select.options[0] as HTMLOptionElement).disabled = true;
    select.value = selected;
    if (select.selectedIndex < 0) select.value = '';
    allow.hidden = webcams.length > 0;
    return webcams.map(({ deviceId }) => deviceId);
  };

  select.addEventListener('change', () => void pick(toSource(select.value)));
  allow.addEventListener('click', async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      const used = stream.getVideoTracks()[0]?.getSettings().deviceId;
      for (const track of stream.getTracks()) track.stop();
      const webcams = await list();
      const chosen = webcams.find((id) => id === used) ?? webcams[0];
      if (!chosen) return onDenied();
      select.value = chosen;
      await pick(toSource(chosen));
    } catch {
      onDenied();
    }
  });
  navigator.mediaDevices.addEventListener('devicechange', () => void list());

  const webcams = await list();
  const saved = sourceSchema.safeParse((await browser.storage.local.get(STORED))[STORED]);
  const source = current ?? (saved.success ? saved.data : null);
  if (source && (source.kind === 'pattern' || webcams.includes(source.deviceId))) {
    select.value = toValue(source);
    if (!current) onPick(source);
  }
}
