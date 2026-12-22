/** Programs that imitate a graphics card on the processor. */
const IMITATIONS = /swiftshader|llvmpipe|softpipe|basic render/i;

/** Imitated graphics take about five times longer to find a hand than the processor alone. */
export function hasGraphicsCard(): boolean {
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2', {
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return false;
  // The browser does not own up to every imitation, but the name does.
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !IMITATIONS.test(name);
}
