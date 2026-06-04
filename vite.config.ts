import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: __dirname,
  plugins: [react()],
  resolve: {
    alias: {
      '@': `${__dirname}/src`,
      '@app': `${__dirname}/src/app`,
      '@components': `${__dirname}/src/components`,
      '@features': `${__dirname}/src/features`,
      '@pages': `${__dirname}/src/pages`,
      '@services': `${__dirname}/src/services`,
      '@types': `${__dirname}/src/types`,
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    sourcemap: false,
  },
  server: {
    port: 3100,
    host: true,
  },
});
