import { afterEach, expect, it, vi } from 'vitest';
import { hasGraphicsCard } from './graphics';

const graphics = (name: string | null) => {
  const loseContext = vi.fn();
  const gl = {
    getExtension: (extension: string) =>
      extension === 'WEBGL_lose_context' ? { loseContext } : { UNMASKED_RENDERER_WEBGL: 1 },
    getParameter: () => name,
  };
  const getContext = vi.fn(() => (name === null ? null : gl));
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      getContext = getContext;
    },
  );
  return { getContext, loseContext };
};

afterEach(() => vi.unstubAllGlobals());

it.each([
  'ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)',
  'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)',
])('trusts a real card and lets go of the context: %s', (name) => {
  const { loseContext } = graphics(name);
  expect(hasGraphicsCard()).toBe(true);
  expect(loseContext).toHaveBeenCalledOnce();
});

it.each([
  'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0)), SwiftShader driver)',
  'ANGLE (Mesa, llvmpipe (LLVM 15.0.7, 256 bits), OpenGL 4.5)',
  'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)',
])('sees through an imitation: %s', (name) => {
  graphics(name);
  expect(hasGraphicsCard()).toBe(false);
});

it('believes the browser when it refuses for being slow', () => {
  const { getContext } = graphics(null);
  expect(hasGraphicsCard()).toBe(false);
  expect(getContext).toHaveBeenCalledWith('webgl2', { failIfMajorPerformanceCaveat: true });
});
