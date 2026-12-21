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
  manifest: {
    name: 'Virtual Camera Studio',
    description: 'Câmera virtual para videochamadas no navegador, processada no seu computador.',
    version: '0.2.0',
    permissions: ['storage', 'offscreen', 'sidePanel'],
    host_permissions: SITES,
    content_scripts: [
      { ...everywhere, js: ['page-bridge.js'] },
      { ...everywhere, js: ['page-camera.js'], world: 'MAIN' },
    ],
    action: { default_title: 'Virtual Camera Studio' },
  },
});
