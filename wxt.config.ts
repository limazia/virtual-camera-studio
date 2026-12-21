import { defineConfig } from 'wxt';

const MEET = 'https://meet.google.com/*';

export default defineConfig({
  outDir: 'dist',
  outDirTemplate: '{{browser}}-mv{{manifestVersion}}-{{mode}}',
  manifest: ({ mode }) => ({
    name: 'Virtual Camera Studio',
    description: 'Câmera virtual para o Google Meet, processada no seu computador.',
    permissions: ['storage', 'offscreen', 'scripting'],
    optional_host_permissions: [MEET],
    // Local test page. Never part of the production build.
    ...(mode === 'production' ? {} : { host_permissions: ['http://localhost/*'] }),
    action: { default_title: 'Abrir Virtual Camera Studio' },
  }),
});
