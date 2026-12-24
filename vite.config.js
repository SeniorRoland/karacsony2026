import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// A build egyetlen, önálló HTML fájl: dupla kattintással, szerver nélkül is fut.
export default defineConfig({ base: './', plugins: [viteSingleFile()], build: { chunkSizeWarningLimit: 3000 } });
