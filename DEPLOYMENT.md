# Vid2Scene App - Vercel Deployment Guide

## 🚀 Deploy to Vercel

### Prerequisites
- Vercel account (free at vercel.com)
- Vid2Scene API key (get from vid2scene.com)

### One-Click Deploy
[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/yourusername/vid2scene-app)

### Manual Deployment

1. **Install Vercel CLI**
   ```bash
   npm i -g vercel
   ```

2. **Login to Vercel**
   ```bash
   vercel login
   ```

3. **Deploy**
   ```bash
   vercel --prod
   ```

### Configuration

The app is configured with:
- ✅ **Serverless API Functions** for Vid2Scene proxy
- ✅ **CORS Headers** for cross-origin requests  
- ✅ **File Upload Handling** via Azure Blob Storage proxy
- ✅ **Automatic Build** with Vite
- ✅ **Environment Detection** for local vs production

### Features Included

- 📹 **Video Upload & Processing**
- 🎯 **3D Gaussian Splat Viewing** 
- 📁 **Job Management & Browsing**
- 💾 **Download PLY/SPZ Files**
- 🎨 **Clean UI** without loading overlays
- 🔄 **Auto Camera Positioning**
- 🛡️ **Error Handling & Fallbacks**

### API Endpoints

The deployment includes these Vercel serverless functions:
- `/api/proxy` - Proxies requests to Vid2Scene API
- `/api/blob-upload` - Handles file uploads to Azure Blob Storage

### Environment Variables

#### Option 1: Pre-configure API Key (Recommended for personal use)
Set up your Vid2Scene API key as an environment variable so it's automatically loaded:

1. **In Vercel Dashboard:**
   - Go to your project settings → Environment Variables
   - Add: `VITE_VID2SCENE_API_KEY` = `yXL3FOrB.nyL7tGA37VD580stcJs6P8AWcFLc7v1C`
   - Deploy again for changes to take effect

2. **For Local Development:**
   ```bash
   # Create .env.local file
   echo "VITE_VID2SCENE_API_KEY=yXL3FOrB.nyL7tGA37VD580stcJs6P8AWcFLc7v1C" > .env.local
   ```

#### Option 2: Manual Entry
Users can still enter their API key directly in the UI if no environment variable is set.

### Troubleshooting

If you encounter issues:
1. Check Vercel function logs
2. Ensure Vid2Scene API key is valid
3. Verify CORS headers are working
4. Check browser network tab for failed requests

### Local Development

```bash
npm install
npm run dev
```

The local development server includes a Vite proxy that handles CORS for Vid2Scene API calls.
