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
        target: 'https://vid2scene.com',
        changeOrigin: true,
        rewrite: (path) => {
          // Handle .ply extension URLs by removing the extension for the API call
          let apiPath = path.replace(/^\/api/, '/api/v1')
          if (apiPath.endsWith('/scene.ply')) {
            apiPath = apiPath.replace('/scene.ply', '/')
          }
          return apiPath
        },
        selfHandleResponse: true, // Important: Handle responses manually
        configure: (proxy, options) => {
          proxy.on('proxyReq', (proxyReq, req, res) => {
            // Forward authorization headers
            if (req.headers.authorization) {
              proxyReq.setHeader('Authorization', req.headers.authorization);
            }
            
            console.log(`Proxying request: ${req.method} ${req.url}`);
            
            // For download requests, ensure we handle them properly
            if (req.url.includes('/download/')) {
              proxyReq.setHeader('Accept', '*/*');
              proxyReq.setHeader('User-Agent', 'Vid2Scene-App/1.0');
            }
          });
          
          proxy.on('proxyRes', (proxyRes, req, res) => {
            console.log(`Proxy response: ${proxyRes.statusCode} for ${req.url}`);
            
            // Handle redirects for download endpoints (including .ply extension URLs)
            if (req.url.includes('/download/') && (proxyRes.statusCode === 302 || proxyRes.statusCode === 301)) {
              const location = proxyRes.headers.location;
              console.log(`Download redirect to: ${location}`);
              
              if (location) {
                // Fetch from Azure Blob Storage server-side
                const https = require('https');
                const http = require('http');
                
                const client = location.startsWith('https:') ? https : http;
                
                const downloadReq = client.get(location, {
                  headers: {
                    'User-Agent': 'Vid2Scene-App/1.0',
                    'Accept': '*/*'
                  }
                }, (downloadRes) => {
                  console.log(`Azure blob response: ${downloadRes.statusCode}`);
                  
                  if (downloadRes.statusCode === 200) {
                    // Set proper headers for CORS
                    res.writeHead(200, {
                      'Content-Type': downloadRes.headers['content-type'] || 'application/octet-stream',
                      'Content-Length': downloadRes.headers['content-length'] || '0',
                      'Access-Control-Allow-Origin': '*',
                      'Access-Control-Allow-Headers': '*',
                      'Access-Control-Allow-Methods': '*',
                      'Cache-Control': 'no-cache'
                    });
                    
                    // Pipe the file content
                    downloadRes.pipe(res);
                  } else {
                    res.writeHead(downloadRes.statusCode, {
                      'Access-Control-Allow-Origin': '*',
                      'Access-Control-Allow-Headers': '*'
                    });
                    res.end(`Failed to fetch from Azure: ${downloadRes.statusCode}`);
                  }
                });
                
                downloadReq.on('error', (err) => {
                  console.error('Download error:', err);
                  res.writeHead(500, {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Headers': '*'
                  });
                  res.end('Failed to download file');
                });
                
                return; // Don't continue with normal proxy handling
              }
            }
            
            // For non-download requests, handle normally
            let body = '';
            proxyRes.on('data', (chunk) => {
              body += chunk;
            });
            
            proxyRes.on('end', () => {
              // Add CORS headers to all responses
              res.writeHead(proxyRes.statusCode, {
                ...proxyRes.headers,
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Headers': '*',
                'Access-Control-Allow-Methods': '*'
              });
              res.end(body);
            });
          });
          
          proxy.on('error', (err, req, res) => {
            console.error('Proxy error:', err);
            if (!res.headersSent) {
              res.writeHead(500, {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Headers': '*'
              });
              res.end('Proxy error occurred');
            }
          });
        }
      },
      '/blob-upload': {
        target: 'https://vid2scenestorage.blob.core.windows.net',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/blob-upload/, ''),
        configure: (proxy, options) => {
          proxy.on('proxyReq', (proxyReq, req, res) => {
            console.log(`Blob upload proxy: ${req.method} ${req.url}`)
            
            // Forward all necessary headers for blob storage
            if (req.headers['x-ms-blob-type']) {
              proxyReq.setHeader('x-ms-blob-type', req.headers['x-ms-blob-type']);
            }
            if (req.headers['content-type']) {
              proxyReq.setHeader('Content-Type', req.headers['content-type']);
            }
            
            // Remove headers that might cause issues
            proxyReq.removeHeader('origin');
            proxyReq.removeHeader('referer');
          });
          
          proxy.on('proxyRes', (proxyRes, req, res) => {
            console.log(`Blob upload response: ${proxyRes.statusCode} for ${req.url}`);
            
            // Add CORS headers to the response
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Access-Control-Allow-Methods', 'PUT, POST, GET, DELETE, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', '*');
          });
          
          proxy.on('error', (err, req, res) => {
            console.error('Blob upload proxy error:', err);
          });
        }
      },
      '/blob-download': {
        target: 'https://vid2scenestorage.blob.core.windows.net',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/blob-download/, ''),
        configure: (proxy, options) => {
          proxy.on('proxyReq', (proxyReq, req, res) => {
            if (req.headers['x-ms-blob-type']) {
              proxyReq.setHeader('x-ms-blob-type', req.headers['x-ms-blob-type']);
            }
          });
        }
      }
    }
  },
  optimizeDeps: {
    exclude: ['@mkkellogg/gaussian-splats-3d']
  }
})