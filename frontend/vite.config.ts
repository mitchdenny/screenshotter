import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    "allowedHosts": ["aspire.dev.internal"],
    proxy: {
      // Proxy API calls to the app service
      '/api': {
        target: process.env.APP_HTTPS || process.env.APP_HTTP,
        changeOrigin: true
      }
    }
  }
})
