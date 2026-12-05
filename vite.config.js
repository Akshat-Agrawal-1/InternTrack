import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const workspace = directory => fileURLToPath(new URL(directory, import.meta.url));

export default defineConfig({
  root: 'frontend',
  oxc: { jsx: { runtime: 'automatic' } },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    fs: {
      allow: ['frontend/', 'shared/', 'node_modules/'].map(workspace),
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/*.sqlite*', '**/*.db', '**/*.db-*']
    },
    proxy: { '/api': 'http://127.0.0.1:' + (process.env.INTERNTRACK_PORT ?? 3001) }
  }
});
