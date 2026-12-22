import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

/** Browsers only offer cameras to secure pages, so these cover every site that can use one. */
const SITES = ['https://*/*', 'http://localhost/*'];
const everywhere = { matches: SITES, all_frames: true, run_at: 'document_start' as const };

const MEDIAPIPE = path.resolve('node_modules/@mediapipe/tasks-vision/wasm');

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  // MediaPipe loads its code with import(), which needs module workers.
  vite: () => ({ plugins: [tailwindcss()], worker: { format: 'es' } }),
  hooks: {
    'build:publicAssets': (_, files) => {
      for (const type of ['js', 'wasm']) {
        const name = `vision_wasm_module_internal.${type}`;
        files.push({
          absoluteSrc: path.join(MEDIAPIPE, name),
          relativeDest: `gestures/${name}`,
        });
      }
    },
  },
  outDir: 'dist',
  outDirTemplate: '{{browser}}-mv{{manifestVersion}}-{{mode}}',
  zip: { artifactTemplate: 'virtual-camera-studio-v{{version}}.zip' },
  // The version comes from package.json, which semantic-release updates.
  manifest: ({ command }) => ({
    name: 'Virtual Camera Studio',
    description: 'Câmera virtual para videochamadas no navegador, processada no seu computador.',
    permissions: ['storage', 'offscreen', 'sidePanel'],
    host_permissions: SITES,
    content_scripts: [
      { ...everywhere, js: ['page-bridge.js'] },
      { ...everywhere, js: ['page-camera.js'], world: 'MAIN' },
    ],
    action: { default_title: 'Virtual Camera Studio' },
    content_security_policy: {
      // connect-src keeps MediaPipe from sending usage data to Google. Nothing here needs a network.
      extension_pages: [
        "script-src 'self' 'wasm-unsafe-eval'",
        "object-src 'self'",
        `connect-src 'self'${command === 'serve' ? ' http://localhost:* ws://localhost:*' : ''}`,
      ].join('; '),
    },
  }),
});
