import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { packer } from './scripts/pack';
export default defineConfig({ plugins: [preact(), packer('dist', 'pack/site.bin')], build: { target: 'es2022', modulePreload: false /* Safari holds on to a hinted file that failed, even after a reload */, chunkSizeWarningLimit: 900 }, server: { proxy: { '/api': 'http://127.0.0.1:8787', '/ws': { target: 'ws://127.0.0.1:8787', ws: true } } } });
