import { cpSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function copyExtensionAssets(outDir: string): Plugin {
  return {
    name: 'copy-extension-assets',
    closeBundle() {
      cpSync(
        resolve(import.meta.dirname, 'extension'),
        resolve(import.meta.dirname, outDir),
        { recursive: true },
      );
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const isExtension = mode === 'extension';
  const outDir = isExtension ? 'dist-extension' : 'dist';

  return {
    plugins: [
      react(),
      ...(isExtension ? [copyExtensionAssets(outDir)] : []),
    ],
    base: isExtension ? './' : '/bauhaus-funhaus/',
    build: {
      outDir,
    },
    server: {
      watch: {
        // Avoid macOS Gatekeeper blocking the unsigned fsevents.node binary
        useFsEvents: false,
      },
    },
  };
});
