// Use different proxy approaches for development vs production
const API_BASE = import.meta.env.DEV ? '/api' : '/api/proxy'

class Vid2SceneAPI {
  constructor() {
    this.apiKey = ''
  }

  setApiKey(key) {
    this.apiKey = key
  }

  // Helper to build the correct API URL for development vs production
  buildApiUrl(endpoint) {
    if (import.meta.env.DEV) {
      // Development: use Vite proxy
      return `${API_BASE}${endpoint}`
    } else {
      // Production: use Vercel serverless function with path parameter
      const path = endpoint.startsWith('/') ? endpoint.substring(1) : endpoint
      return `${API_BASE}?path=${encodeURIComponent(path)}`
    }
  }

  async generateUploadUrl(fileExtension) {
    console.log('Generating upload URL for extension:', fileExtension)
    
    const response = await fetch(this.buildApiUrl('/generate-upload-url/'), {
      method: 'POST',
      headers: {
        'Authorization': `Api-Key ${this.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ file_extension: fileExtension })
    })

    console.log(`Upload URL response: ${response.status} ${response.statusText}`)

    if (!response.ok) {
      const errorText = await response.text()
      console.error('Upload URL generation failed:', errorText)
      throw new Error(`Failed to generate upload URL: ${response.status} ${response.statusText} - ${errorText}`)
    }

    const result = await response.json()
    console.log('Upload URL data:', result)
    return result
  }

  async uploadFile(uploadUrl, file) {
    console.log(`Uploading file: ${file.name} (${file.size} bytes) to ${uploadUrl}`)
    
    // Check file size - Vercel serverless functions have payload limits
    const maxProxySize = 4 * 1024 * 1024 // 4MB limit for Vercel serverless functions
    const maxDirectSize = 10 * 1024 * 1024 // 10MB limit before using chunked upload
    const useDirectUpload = !import.meta.env.DEV && file.size > maxProxySize && file.size <= maxDirectSize
    const useChunkedUpload = !import.meta.env.DEV && file.size > maxDirectSize
    
    if (uploadUrl.includes('vid2scenestorage.blob.core.windows.net')) {
      // For very large files, use chunked upload
      if (useChunkedUpload) {
        console.log(`File size (${file.size} bytes) requires chunked upload...`)
        return await this.uploadFileChunked(uploadUrl, file)
      }
      
      // For large files in production, try direct upload first
      if (useDirectUpload) {
        console.log(`File size (${file.size} bytes) exceeds proxy limit, attempting direct upload...`)
        try {
          const response = await fetch(uploadUrl, {
            method: 'PUT',
            headers: {
              'x-ms-blob-type': 'BlockBlob',
              'Content-Type': file.type || 'application/octet-stream'
            },
            body: file
          })

          console.log(`Direct upload response: ${response.status} ${response.statusText}`)

          if (response.ok) {
            console.log('File uploaded successfully via direct upload')
            return
          } else {
            const errorText = await response.text()
            console.error(`Direct upload failed: ${errorText}`)
            throw new Error(`Direct upload failed: ${response.status} ${response.statusText}`)
          }
        } catch (directError) {
          console.error('Direct upload failed, will try proxy as fallback:', directError)
          // Fall through to proxy attempt
        }
      }
      
      // Try proxy upload (for small files or as fallback)
      try {
        let proxyPath;
        
        if (import.meta.env.DEV) {
          // Development: use Vite proxy
          const url = new URL(uploadUrl)
          proxyPath = `/blob-upload${url.pathname}${url.search}`
        } else {
          // Production: use Edge Runtime for large files, regular serverless for small files
          if (file.size > maxProxySize) {
            proxyPath = `/api/blob-upload-edge?url=${encodeURIComponent(uploadUrl)}`
          } else {
            proxyPath = `/api/blob-upload?url=${encodeURIComponent(uploadUrl)}`
          }
        }
        
        console.log(`Using proxy path: ${proxyPath}`)
        
        const response = await fetch(proxyPath, {
          method: 'PUT',
          headers: {
            'x-ms-blob-type': 'BlockBlob',
            'Content-Type': file.type || 'application/octet-stream'
          },
          body: file
        })

        console.log(`Proxy upload response: ${response.status} ${response.statusText}`)

        if (response.ok) {
          console.log('File uploaded successfully via proxy')
          return
        } else {
          const errorText = await response.text()
          console.error(`Proxy upload failed: ${errorText}`)
          
          // If proxy fails due to size limit and we haven't tried edge runtime yet
          if (response.status === 413 && !useDirectUpload && !import.meta.env.DEV) {
            console.log('Proxy failed due to size limit, retrying with Edge Runtime...')
            const edgeResponse = await fetch(`/api/blob-upload-edge?url=${encodeURIComponent(uploadUrl)}`, {
              method: 'PUT',
              headers: {
                'x-ms-blob-type': 'BlockBlob',
                'Content-Type': file.type || 'application/octet-stream'
              },
              body: file
            })

            if (edgeResponse.ok) {
              console.log('File uploaded successfully via Edge Runtime (fallback)')
              return
            }
          }
          
          throw new Error(`Failed to upload file: ${response.status} ${response.statusText}`)
        }
      } catch (proxyError) {
        console.error('Proxy upload failed:', proxyError)
        
        // If we haven't tried edge runtime yet and this is a size-related error
        if (!useDirectUpload && (proxyError.message.includes('413') || proxyError.message.includes('Too Large')) && !import.meta.env.DEV) {
          console.log('Attempting Edge Runtime as final fallback...')
          try {
            const response = await fetch(`/api/blob-upload-edge?url=${encodeURIComponent(uploadUrl)}`, {
              method: 'PUT',
              headers: {
                'x-ms-blob-type': 'BlockBlob',
                'Content-Type': file.type || 'application/octet-stream'
              },
              body: file
            })

            if (response.ok) {
              console.log('File uploaded successfully via Edge Runtime (final fallback)')
              return
            }
          } catch (finalError) {
            console.error('All upload methods failed:', finalError)
          }
        }
        
        throw proxyError
      }
    }

    // This should not happen in normal operation
    throw new Error('Unsupported upload URL format')
  }

  async createJob(blobName, title) {
    console.log('Creating job with blob_name:', blobName)
    console.log('Title:', title)
    
    // The blob_name should be in format "videos/filename.ext" (WITHOUT media/ prefix)
    // The API response gives us the correct format, so use it as-is
    let cleanBlobName = blobName
    
    // If blob_name looks like a full URL, extract just the path part
    if (blobName.includes('vid2scenestorage.blob.core.windows.net')) {
      try {
        const url = new URL(blobName)
        // Remove leading slash and extract path after /media/
        const fullPath = url.pathname.substring(1) // Remove leading slash
        if (fullPath.startsWith('media/')) {
          cleanBlobName = fullPath.substring(6) // Remove "media/" prefix to get "videos/filename.ext"
        } else {
          cleanBlobName = fullPath
        }
        console.log('Extracted blob name from URL:', cleanBlobName)
      } catch (e) {
        console.warn('Could not parse blob URL:', e)
      }
    }
    
    // Remove media/ prefix if it was accidentally added
    if (cleanBlobName.startsWith('media/')) {
      cleanBlobName = cleanBlobName.substring(6) // Remove "media/" prefix
      console.log('Removed media/ prefix:', cleanBlobName)
    }
    
    // Try converting file extension to lowercase (Vid2Scene might be case-sensitive)
    if (cleanBlobName.endsWith('.MOV')) {
      const lowercaseVersion = cleanBlobName.replace('.MOV', '.mov')
      console.log(`Trying lowercase extension: ${cleanBlobName} -> ${lowercaseVersion}`)
      cleanBlobName = lowercaseVersion
    }
    
    // Validate blob_name format
    const validPattern = /^videos\/[a-f0-9-]+\.(mov|mp4|avi|webm)$/i
    if (!validPattern.test(cleanBlobName)) {
      console.warn(`Blob name doesn't match expected pattern: ${cleanBlobName}`)
      console.warn('Expected pattern: videos/{uuid}.{extension}')
    }
    
    const jobData = {
      blob_name: cleanBlobName,
      title: title,
      public: false,
      reconstruction_method: 'glomap',
      training_max_num_gaussians: 300000,
      training_num_steps: 10000
    }
    
    console.log('Job data being sent:', jobData)
    
    const response = await fetch(this.buildApiUrl('/submit-job/'), {
      method: 'POST',
      headers: {
        'Authorization': `Api-Key ${this.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(jobData)
    })

    console.log(`Job creation response: ${response.status} ${response.statusText}`)

    if (!response.ok) {
      const errorText = await response.text()
      console.error('Job creation failed:', errorText)
      throw new Error(`Failed to create job: ${response.status} ${response.statusText} - ${errorText}`)
    }

    const result = await response.json()
    console.log('Job created successfully:', result)
    return result
  }

  async checkJobStatus(jobId) {
    const response = await fetch(this.buildApiUrl(`/jobs/${jobId}/`), {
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
    const response = await fetch(this.buildApiUrl(`/jobs/${jobId}/download/${fileType}/`), {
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
      
      const response = await fetch(this.buildApiUrl(`/jobs/${jobId}/download/${fileType}/`), {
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
      const response = await fetch(this.buildApiUrl(`/jobs/${jobId}/preview/`), {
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
    const response = await fetch(this.buildApiUrl(`/jobs/?limit=${limit}&offset=${offset}`), {
      headers: {
        'Authorization': `Api-Key ${this.apiKey}`
      }
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Failed to fetch jobs: ${response.status} ${response.statusText} - ${errorText}`)
    }

    return response.json()
  }

  // Enhanced method to get PLY data as blob for viewer loading with explicit proxy usage
  async getPlyBlob(jobId) {
    try {
      console.log(`Getting PLY blob for job ${jobId} via server proxy`)
      
      const response = await fetch(this.buildApiUrl(`/jobs/${jobId}/download/ply/`), {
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
      const plyUrl = this.buildApiUrl(`/jobs/${jobId}/download/ply/scene.ply`)
      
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

  // Chunked upload for very large files
  async uploadFileChunked(uploadUrl, file) {
    console.log(`Starting chunked upload for ${file.name} (${file.size} bytes)`)
    
    const chunkSize = 1024 * 1024 // 1MB chunks
    const totalChunks = Math.ceil(file.size / chunkSize)
    const blockIds = []
    
    // Generate block IDs
    for (let i = 0; i < totalChunks; i++) {
      blockIds.push(btoa(`block-${i.toString().padStart(6, '0')}`))
    }
    
    console.log(`Uploading ${totalChunks} chunks of ${chunkSize} bytes each`)
    
    // Upload each chunk
    for (let i = 0; i < totalChunks; i++) {
      const start = i * chunkSize
      const end = Math.min(start + chunkSize, file.size)
      const chunk = file.slice(start, end)
      
      console.log(`Uploading chunk ${i + 1}/${totalChunks} (${chunk.size} bytes)`)
      
      // Send chunk directly as binary data with metadata in headers
      const response = await fetch('/api/blob-upload-chunked', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Upload-Action': 'upload-chunk',
          'X-Upload-Url': encodeURIComponent(uploadUrl),
          'X-Chunk-Index': i.toString(),
          'X-Total-Chunks': totalChunks.toString(),
          'X-Block-Id': blockIds[i]
        },
        body: chunk
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(`Chunk ${i + 1} upload failed: ${errorData.error}`)
      }
      
      console.log(`Chunk ${i + 1}/${totalChunks} uploaded successfully`)
    }
    
    // Commit all blocks
    console.log('Committing all chunks to create final blob...')
    const commitResponse = await fetch('/api/blob-upload-chunked', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        action: 'commit-blocks',
        uploadUrl,
        blockIds
      })
    })
    
    if (!commitResponse.ok) {
      const errorData = await commitResponse.json()
      throw new Error(`Block commit failed: ${errorData.error}`)
    }
    
    console.log('Chunked upload completed successfully!')
  }
}

export const vid2sceneAPI = new Vid2SceneAPI()