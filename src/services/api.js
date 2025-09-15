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
    
    const fileSizeMB = file.size / 1024 / 1024
    const CHUNK_SIZE = 3 * 1024 * 1024 // 3MB chunks to stay under Vercel's 4.5MB limit
    
    console.log(`File size: ${fileSizeMB.toFixed(2)}MB`)
    
    // For all Azure Blob Storage uploads, use chunked approach through proxy to handle CORS
    if (uploadUrl.includes('vid2scenestorage.blob.core.windows.net')) {
      
      // If file is small enough, upload in one piece through proxy
      if (file.size <= CHUNK_SIZE) {
        console.log(`Small file (${fileSizeMB.toFixed(2)}MB) - single upload via proxy`)
        return this.uploadSingleFile(uploadUrl, file, onProgress)
      }
      
      // For larger files, use chunked upload through proxy
      console.log(`Large file (${fileSizeMB.toFixed(2)}MB) - using chunked upload via proxy`)
      return this.uploadFileInChunks(uploadUrl, file, CHUNK_SIZE, onProgress)
    }

    // For non-Azure URLs, attempt direct upload
    console.log('Non-Azure URL - attempting direct upload')
    return this.uploadSingleFile(uploadUrl, file, onProgress, true)
  }

  async uploadSingleFile(uploadUrl, file, onProgress, isDirect = false) {
    try {
      let targetUrl, requestOptions
      
      if (isDirect) {
        targetUrl = uploadUrl
        requestOptions = {
          method: 'PUT',
          headers: {
            'x-ms-blob-type': 'BlockBlob',
            'Content-Type': file.type || 'application/octet-stream',
            'Content-Length': file.size.toString()
          },
          body: file
        }
      } else {
        // Use proxy
        const url = new URL(uploadUrl)
        targetUrl = `/blob-upload${url.pathname}${url.search}`
        requestOptions = {
          method: 'PUT',
          headers: {
            'x-ms-blob-type': 'BlockBlob',
            'Content-Type': file.type || 'application/octet-stream',
            'Content-Length': file.size.toString()
          },
          body: file
        }
      }
      
      if (onProgress) onProgress(10)
      
      const response = await fetch(targetUrl, requestOptions)
      
      console.log(`${isDirect ? 'Direct' : 'Proxy'} upload response: ${response.status} ${response.statusText}`)

      if (!response.ok) {
        const errorText = await response.text()
        console.error(`${isDirect ? 'Direct' : 'Proxy'} upload failed: ${errorText}`)
        throw new Error(`Failed to upload file: ${response.status} ${response.statusText}`)
      }
      
      console.log(`File uploaded successfully via ${isDirect ? 'direct' : 'proxy'} upload`)
      if (onProgress) onProgress(100)
      
    } catch (error) {
      console.error(`${isDirect ? 'Direct' : 'Proxy'} upload failed:`, error)
      throw error
    }
  }

  async uploadFileInChunks(uploadUrl, file, chunkSize, onProgress) {
    console.log(`Starting chunked upload: ${Math.ceil(file.size / chunkSize)} chunks of ${(chunkSize / 1024 / 1024).toFixed(1)}MB each`)
    
    // For chunked uploads, we need to upload the file in multiple smaller pieces
    // Since Azure Block Blob API is complex through proxy, let's try a simpler approach:
    // Upload the file in sequential chunks and reassemble on the server side
    
    const totalChunks = Math.ceil(file.size / chunkSize)
    const uploadId = Date.now().toString() + Math.random().toString(36).substr(2, 9)
    
    try {
      // Upload each chunk
      for (let i = 0; i < totalChunks; i++) {
        const start = i * chunkSize
        const end = Math.min(start + chunkSize, file.size)
        const chunk = file.slice(start, end)
        
        console.log(`Uploading chunk ${i + 1}/${totalChunks} (${start}-${end})`)
        
        const url = new URL(uploadUrl)
        // Use a special chunk upload endpoint with metadata
        const chunkPath = `/blob-upload${url.pathname}${url.search}&chunkIndex=${i}&totalChunks=${totalChunks}&uploadId=${uploadId}`
        
        const response = await fetch(chunkPath, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Length': chunk.size.toString(),
            'X-Chunk-Index': i.toString(),
            'X-Total-Chunks': totalChunks.toString(),
            'X-Upload-Id': uploadId,
            'X-Original-Filename': file.name,
            'X-Original-Content-Type': file.type || 'application/octet-stream'
          },
          body: chunk
        })
        
        if (!response.ok) {
          const errorText = await response.text()
          console.error(`Chunk ${i + 1} upload failed: ${errorText}`)
          throw new Error(`Failed to upload chunk ${i + 1}: ${response.status} ${response.statusText}`)
        }
        
        console.log(`Chunk ${i + 1}/${totalChunks} uploaded successfully`)
        
        // Update progress (reserve last 10% for finalization)
        if (onProgress) {
          const progress = Math.round(((i + 1) / totalChunks) * 90)
          onProgress(progress)
        }
      }
      
      // Finalize the upload by telling the server to reassemble chunks
      console.log('Finalizing chunked upload...')
      const url = new URL(uploadUrl)
      const finalizePath = `/blob-upload${url.pathname}${url.search}&finalize=true&uploadId=${uploadId}&totalChunks=${totalChunks}`
      
      const finalizeResponse = await fetch(finalizePath, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Upload-Id': uploadId,
          'X-Total-Chunks': totalChunks.toString(),
          'X-Original-Content-Type': file.type || 'application/octet-stream'
        },
        body: JSON.stringify({
          uploadId,
          totalChunks,
          originalSize: file.size,
          originalName: file.name,
          contentType: file.type || 'application/octet-stream'
        })
      })
      
      if (!finalizeResponse.ok) {
        const errorText = await finalizeResponse.text()
        console.error(`Finalization failed: ${errorText}`)
        throw new Error(`Failed to finalize upload: ${finalizeResponse.status} ${finalizeResponse.statusText}`)
      }
      
      console.log('Chunked upload completed successfully!')
      if (onProgress) onProgress(100)
      
    } catch (error) {
      console.error('Chunked upload failed:', error)
      throw new Error(`Chunked upload failed: ${error.message}`)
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