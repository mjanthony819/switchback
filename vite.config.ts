import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  base: '/switchback/',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        how: path.resolve(__dirname, 'how/index.html'),
        app: path.resolve(__dirname, 'app/index.html'),
      },
    },
  },
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
})
