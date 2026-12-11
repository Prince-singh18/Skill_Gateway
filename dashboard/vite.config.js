
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5001',
        changeOrigin: true,
        xfwd: true,
      },
      '/auth': {
        target: 'http://127.0.0.1:5001',
        changeOrigin: true,
        xfwd: true,
      },
      '/login': {
        target: 'http://127.0.0.1:5001',
        changeOrigin: true,
        xfwd: true,
      },
      '/login.html': {
        target: 'http://127.0.0.1:5001',
        changeOrigin: true,
        xfwd: true,
      },
      '/logout': {
        target: 'http://127.0.0.1:5001',
        changeOrigin: true,
        xfwd: true,
      },
      '/Frontend': {
        target: 'http://127.0.0.1:5001',
        changeOrigin: true,
        xfwd: true,
      },
    },
  },
})
