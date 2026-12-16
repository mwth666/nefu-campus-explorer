import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  plugins: [viteSingleFile({ removeViteModuleLoader: true, useRecommendedBuildConfig: true })],
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 8000,
    cssCodeSplit: false,
    assetsInlineLimit: 100000000,
  },
});
