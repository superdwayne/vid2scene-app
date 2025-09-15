import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/',
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        manualChunks: {
          'gaussian-splats': ['@mkkellogg/gaussian-splats-3d'],
          'vendor': ['react', 'react-dom'],
          'icons': ['lucide-react']
        }
      }
    },
    chunkSizeWarningLimit: 1000
  },
  server: {
    port: 3000,
    open: true,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp'
    },
    proxy: {
      '/api': {
        target: 'https://vid2scene-public-9cfhw6rp0-dpms-projects-8cd1083b.vercel.app',
        changeOrigin: true,
        configure: (proxy, _options) => {
          proxy.on('proxyReq', (proxyReq, req, _res) => {
            console.log(`[DEV PROXY] ${req.method} ${req.url} -> Production Vercel`);
          });
        }
      },
      '/blob-upload': {
        // For large uploads (>5 MB) Vercel's serverless function limit is exceeded, so
        // when running the Vite dev server we stream the file **directly** to Azure
        // Blob Storage.  We still keep the same client-side path structure
        // (/blob-upload/<container>/<blob>?SAS) but strip the leading prefix so the
        // request path matches Azure's expected format.
        target: 'https://vid2scenestorage.blob.core.windows.net',
        changeOrigin: true,
        // Remove the "/blob-upload" prefix before forwarding so
        //   /blob-upload/container/blob -> /container/blob
        rewrite: (path) => path.replace(/^\/blob-upload/, ''),
        configure: (proxy, _options) => {
          proxy.on('proxyReq', (proxyReq, req, _res) => {
            console.log(`[DEV PROXY] ${req.method} ${req.url} -> Azure Blob Storage`);
          });
        }
      }
    }
  },
  optimizeDeps: {
    exclude: ['@mkkellogg/gaussian-splats-3d']
  }
})