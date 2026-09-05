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
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('firebase')) return 'firebase';
          if (id.includes('react-router')) return 'router';
          if (id.includes('react-dom') || id.includes('/react/')) return 'react-vendor';
          if (id.includes('lucide-react')) return 'icons';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 3100,
    host: true,
  },
});
