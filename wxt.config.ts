import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

/** Browsers only offer cameras to secure pages, so these cover every site that can use one. */
const SITES = ['https://*/*', 'http://localhost/*'];
const everywhere = { matches: SITES, all_frames: true, run_at: 'document_start' as const };

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  outDir: 'dist',
  outDirTemplate: '{{browser}}-mv{{manifestVersion}}-{{mode}}',
  zip: { artifactTemplate: 'virtual-camera-studio-v{{version}}.zip' },
  // The version comes from package.json, which semantic-release updates.
  manifest: {
    name: 'Virtual Camera Studio',
    description: 'Câmera virtual para videochamadas no navegador, processada no seu computador.',
    permissions: ['storage', 'offscreen', 'sidePanel'],
    host_permissions: SITES,
    content_scripts: [
      { ...everywhere, js: ['page-bridge.js'] },
      { ...everywhere, js: ['page-camera.js'], world: 'MAIN' },
    ],
    action: { default_title: 'Virtual Camera Studio' },
  },
});
