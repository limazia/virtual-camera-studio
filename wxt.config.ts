import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

/** Local test page and a stand-in for a call site. Never part of the production build. */
const TEST_SITES = ['http://localhost/*', 'https://teams.microsoft.com/*'];

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  outDir: 'dist',
  outDirTemplate: '{{browser}}-mv{{manifestVersion}}-{{mode}}',
  manifest: ({ mode }) => ({
    name: 'Virtual Camera Studio',
    description: 'Câmera virtual para videochamadas no navegador, processada no seu computador.',
    permissions: ['storage', 'offscreen', 'scripting', 'sidePanel'],
    // The user activates one site at a time. Nothing is granted on install.
    optional_host_permissions: ['https://*/*'],
    ...(mode === 'production'
      ? {}
      : { host_permissions: mode === 'e2e' ? TEST_SITES : TEST_SITES.slice(0, 1) }),
    action: { default_title: 'Virtual Camera Studio' },
  }),
});
