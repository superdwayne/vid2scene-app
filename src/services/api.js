// Use different API base depending on environment
const API_BASE = '/api' // Always use /api prefix for proper Vercel routing

class Vid2SceneAPI {
  constructor() {
    // Try to get API key from environment variables first, fallback to empty string
    this.apiKey = import.meta.env.VITE_VID2SCENE_API_KEY || ''
    
    // If we have an API key from environment, log it (partially masked for security)
    if (this.apiKey) {
      console.log(`API key loaded from environment: ${this.apiKey.substring(0, 8)}...`)
    }
  }

  setApiKey(key) {
    this.apiKey = key
    console.log(`API key set manually: ${key.substring(0, 8)}...`)
  }

  getApiKey() {
    return this.apiKey
  }

  async generateUploadUrl(fileExtension) {
    console.log(`Generating upload URL for extension: ${fileExtension}`)
    
    const response = await fetch(`${API_BASE}/generate-upload-url/`, {
      method: 'POST',
      headers: {
        'Authorization': `Api-Key ${this.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ file_extension: fileExtension })
    })

    console.log(`Generate upload URL response: ${response.status} ${response.statusText}`)

    if (!response.ok) {
      const errorText = await response.text()
      console.error(`Generate upload URL failed: ${errorText}`)
      throw new Error(`Failed to generate upload URL: ${response.status} ${response.statusText} - ${errorText}`)
    }

    const data = await response.json()
    console.log('Upload URL data:', data)
    return data
  }

  async uploadFile(uploadUrl, file, onProgress) {
    console.log(`Uploading file: ${file.name} (${file.size} bytes) to ${uploadUrl}`)
    
    // Always try proxy first for Azure Blob Storage to handle CORS properly
    if (uploadUrl.includes('vid2scenestorage.blob.core.windows.net')) {
      try {
        // Extract the path from the Azure URL
        const url = new URL(uploadUrl)
        const proxyPath = `/blob-upload${url.pathname}${url.search}`
        
        console.log(`Using proxy path: ${proxyPath}`)
        
        // Report initial progress
        if (onProgress) onProgress(10)
        
        const response = await fetch(proxyPath, {
          method: 'PUT',
          headers: {
            'x-ms-blob-type': 'BlockBlob',
            'Content-Type': file.type || 'application/octet-stream',
            'Content-Length': file.size.toString()
          },
          body: file
        })

        console.log(`Proxy upload response: ${response.status} ${response.statusText}`)

        if (!response.ok) {
          const errorText = await response.text()
          console.error(`Proxy upload failed: ${errorText}`)
          
          // Check if it's a size limit error and provide helpful message
          if (response.status === 413 || errorText.includes('too large') || errorText.includes('Request Entity Too Large')) {
            throw new Error(`File too large for proxy upload (${(file.size / 1024 / 1024).toFixed(2)}MB). This is a limitation of the current proxy setup.`)
          }
          
          throw new Error(`Failed to upload file via proxy: ${response.status} ${response.statusText}`)
        }
        
        console.log('File uploaded successfully via proxy')
        if (onProgress) onProgress(100)
        return
        
      } catch (proxyError) {
        console.error('Proxy upload failed:', proxyError)
        
        // If proxy fails due to size limits, provide clear guidance
        if (proxyError.message.includes('too large') || proxyError.message.includes('413')) {
          throw new Error(`Upload failed: File is too large (${(file.size / 1024 / 1024).toFixed(2)}MB) for the current proxy setup. Please try with a smaller file or contact support for large file upload options.`)
        }
        
        // For other proxy errors, attempt direct upload as fallback
        console.warn('Attempting direct upload as fallback...')
      }
    }

    // Fallback to direct upload (will likely fail due to CORS in browser, but worth trying)
    console.log('Attempting direct upload to Azure...')
    try {
      const response = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'x-ms-blob-type': 'BlockBlob',
          'Content-Type': file.type || 'application/octet-stream',
          'Content-Length': file.size.toString()
        },
        body: file
      })

      console.log(`Direct upload response: ${response.status} ${response.statusText}`)

      if (!response.ok) {
        const errorText = await response.text()
        console.error(`Direct upload failed: ${errorText}`)
        throw new Error(`Failed to upload file directly: ${response.status} ${response.statusText}`)
      }
      
      console.log('File uploaded successfully via direct upload')
      if (onProgress) onProgress(100)
      
    } catch (directError) {
      console.error('Direct upload also failed:', directError)
      
      // Provide helpful error message about CORS and file size limitations
      if (directError.message.includes('Failed to fetch') || directError.message.includes('CORS')) {
        throw new Error(`Upload failed due to browser CORS restrictions. The proxy couldn't handle this file size (${(file.size / 1024 / 1024).toFixed(2)}MB). Please try with a smaller file.`)
      }
      
      throw new Error(`Upload failed: ${directError.message}`)
    }
  }


  async createJob(blobName, title) {
    const response = await fetch(`${API_BASE}/submit-job/`, {
      method: 'POST',
      headers: {
        'Authorization': `Api-Key ${this.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        blob_name: blobName,
        title: title,
        public: false,
        reconstruction_method: 'glomap',
        training_max_num_gaussians: 300000,
        training_num_steps: 10000
      })
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Failed to create job: ${response.status} ${response.statusText} - ${errorText}`)
    }

    return response.json()
  }

  async checkJobStatus(jobId) {
    const response = await fetch(`${API_BASE}/jobs/${jobId}/`, {
      headers: {
        'Authorization': `Api-Key ${this.apiKey}`
      }
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Failed to check job status: ${response.status} ${response.statusText} - ${errorText}`)
    }

    return response.json()
  }

  async getSplatData(jobId, fileType) {
    const response = await fetch(`${API_BASE}/jobs/${jobId}/download/${fileType}/`, {
      headers: {
        'Authorization': `Api-Key ${this.apiKey}`
      }
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Failed to get ${fileType} data: ${response.status} ${response.statusText} - ${errorText}`)
    }

    return response
  }

  async downloadFile(jobId, fileType) {
    try {
      console.log(`Starting download: ${fileType} for job ${jobId}`)
      
      const response = await fetch(`${API_BASE}/jobs/${jobId}/download/${fileType}/`, {
        headers: {
          'Authorization': `Api-Key ${this.apiKey}`,
          'Accept': 'application/octet-stream, */*'
        },
        mode: 'cors' // Explicitly use CORS mode with our proxy
      })

      console.log(`Download response: ${response.status} ${response.statusText}`)

      if (response.ok) {
        const blob = await response.blob()
        console.log(`Downloaded blob: ${blob.size} bytes`)
        
        // Create download link
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${jobId}_scene.${fileType}`
        document.body.appendChild(a)
        a.click()
        window.URL.revokeObjectURL(url)
        document.body.removeChild(a)
        
        console.log(`File downloaded successfully: ${jobId}_scene.${fileType}`)
      } else {
        const errorText = await response.text()
        throw new Error(`Failed to download ${fileType} file: ${response.status} ${response.statusText} - ${errorText}`)
      }
    } catch (error) {
      console.error(`Download failed:`, error)
      throw error
    }
  }

  async getPreviewUrl(jobId) {
    try {
      const response = await fetch(`${API_BASE}/jobs/${jobId}/preview/`, {
        method: 'HEAD',
        headers: {
          'Authorization': `Api-Key ${this.apiKey}`
        },
        redirect: 'manual'
      })

      if (response.status === 302) {
        const location = response.headers.get('Location')
        return location
      }
    } catch (err) {
      console.error('Failed to get preview:', err)
    }
    return null
  }

  async getJobs(limit = 20, offset = 0) {
    // Use a different approach - pass query params through the proxy correctly
    const url = `${API_BASE}/proxy?path=/api/v1/jobs/&limit=${limit}&offset=${offset}`;
    console.log(`Making request to: ${url}`);
    
    const response = await fetch(url, {
      headers: {
        'Authorization': `Api-Key ${this.apiKey}`
      }
    })

    console.log(`Response status: ${response.status} ${response.statusText}`);

    if (!response.ok) {
      const errorText = await response.text()
      console.error(`API Error Response: ${errorText}`);
      throw new Error(`Failed to fetch jobs: ${response.status} ${response.statusText} - ${errorText}`)
    }

    return response.json()
  }

  async getJobStatus(jobId) {
    const url = `${API_BASE}/proxy?path=/api/v1/jobs/${jobId}/`;
    console.log(`Getting job status for ${jobId}: ${url}`);
    
    const response = await fetch(url, {
      headers: {
        'Authorization': `Api-Key ${this.apiKey}`
      }
    })

    console.log(`Job status response: ${response.status} ${response.statusText}`);

    if (!response.ok) {
      const errorText = await response.text()
      console.error(`Job status API Error: ${errorText}`);
      throw new Error(`Failed to fetch job status: ${response.status} ${response.statusText} - ${errorText}`)
    }

    return response.json()
  }

  // Enhanced method to get PLY data as blob for viewer loading with explicit proxy usage
  async getPlyBlob(jobId) {
    try {
      console.log(`Getting PLY blob for job ${jobId} via server proxy`)
      
      const response = await fetch(`${API_BASE}/jobs/${jobId}/download/ply/`, {
        method: 'GET',
        headers: {
          'Authorization': `Api-Key ${this.apiKey}`,
          'Accept': 'application/octet-stream, */*',
          'Cache-Control': 'no-cache'
        },
        mode: 'cors', // Use CORS mode with our server proxy
        redirect: 'error' // Don't follow redirects client-side - let server handle them
      })

      console.log(`PLY download response: ${response.status} ${response.statusText}`)
      console.log('Response headers:', Object.fromEntries(response.headers.entries()))

      if (!response.ok) {
        const errorText = await response.text()
        console.error(`PLY download failed: ${response.status} ${response.statusText} - ${errorText}`)
        throw new Error(`Failed to get PLY data: ${response.status} ${response.statusText} - ${errorText}`)
      }

      const blob = await response.blob()
      console.log(`Got PLY blob via server proxy: ${blob.size} bytes, type: ${blob.type}`)
      
      // Log first few bytes to verify it's a PLY file
      const firstBytes = await blob.slice(0, 50).text()
      console.log('First 50 bytes of PLY file:', firstBytes)
      
      return blob
    } catch (error) {
      console.error(`Failed to get PLY blob via server proxy:`, error)
      throw error
    }
  }

  // Create a URL that serves the PLY file with proper filename for format detection
  async createPlyUrl(jobId) {
    try {
      console.log(`Creating PLY URL for job ${jobId}`)
      
      // Use the direct API endpoint with .ply extension for format detection
      const plyUrl = `${API_BASE}/jobs/${jobId}/download/ply/scene.ply`
      
      // Test if the URL is accessible
      const testResponse = await fetch(plyUrl, {
        method: 'HEAD',
        headers: {
          'Authorization': `Api-Key ${this.apiKey}`
        }
      })
      
      if (testResponse.ok) {
        console.log(`PLY URL is accessible: ${plyUrl}`)
        return plyUrl
      } else {
        throw new Error(`PLY URL not accessible: ${testResponse.status}`)
      }
    } catch (error) {
      console.error(`Failed to create PLY URL:`, error)
      throw error
    }
  }

  // Create a temporary data URL for the PLY file
  async createPlyDataUrl(jobId) {
    try {
      console.log(`Creating PLY data URL for job ${jobId}`)
      
      const blob = await this.getPlyBlob(jobId)
      const arrayBuffer = await blob.arrayBuffer()
      const base64 = btoa(String.fromCharCode(...new Uint8Array(arrayBuffer)))
      
      // Create a data URL with proper MIME type
      const dataUrl = `data:model/ply;base64,${base64}`
      
      console.log(`Created PLY data URL: ${dataUrl.length} characters`)
      return dataUrl
    } catch (error) {
      console.error(`Failed to create PLY data URL:`, error)
      throw error
    }
  }
}

export const vid2sceneAPI = new Vid2SceneAPI()