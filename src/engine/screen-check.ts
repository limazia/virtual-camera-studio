/**
 * Confirms that the real screen picker works from the offscreen document.
 * Temporary: replaced by the screen source once that is proven.
 */
export async function checkScreenCapture(): Promise<{ ok: boolean; detail: string }> {
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
    const settings = stream.getVideoTracks()[0]?.getSettings();
    for (const track of stream.getTracks()) track.stop();
    return { ok: true, detail: `${settings?.width} × ${settings?.height}` };
  } catch (error) {
    return { ok: false, detail: error instanceof DOMException ? error.name : 'UnknownError' };
  }
}
