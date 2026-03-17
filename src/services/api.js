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
    // Ensure extension is lowercase
    const normalizedExtension = fileExtension.toLowerCase()
    console.log(`=== MOBILE API DEBUG: Generating upload URL ===`)
    console.log(`Extension: ${normalizedExtension} (original: ${fileExtension})`)
    console.log(`API Base: ${API_BASE}`)
    console.log(`User Agent: ${navigator.userAgent}`)
    console.log(`Network Status: ${navigator.onLine ? 'Online' : 'Offline'}`)
    
    const url = `${API_BASE}/generate-upload-url/`
    console.log(`Full URL: ${url}`)
    
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Api-Key ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ file_extension: normalizedExtension })
      })

      console.log(`Generate upload URL response: ${response.status} ${response.statusText}`)
      console.log(`Response headers:`, Object.fromEntries(response.headers.entries()))

      if (!response.ok) {
        const errorText = await response.text()
        console.error(`Generate upload URL failed: ${errorText}`)
        throw new Error(`Failed to generate upload URL: ${response.status} ${response.statusText} - ${errorText}`)
      }

      const data = await response.json()
      console.log('Upload URL data:', data)
      return data
    } catch (error) {
      console.error('=== MOBILE API DEBUG: generateUploadUrl failed ===', error)
      console.error('Error details:', {
        message: error.message,
        name: error.name,
        stack: error.stack
      })
      throw error
    }
  }

  async uploadFile(uploadUrl, file, onProgress) {
    console.log(`Uploading file: ${file.name} (${file.size} bytes) to ${uploadUrl}`)
    
    const fileSizeMB = file.size / 1024 / 1024
    console.log(`File size: ${fileSizeMB.toFixed(2)}MB`)
    
    // Auto-compress large files to make them work with Netlify functions
    let fileToUpload = file
    if (fileSizeMB > 10) {
      try {
        console.log('Large file detected, compressing before upload...')
        const compressionProgress = (progress) => {
          if (onProgress) onProgress(progress * 0.3) // 0-30% for compression
        }
        
        fileToUpload = await this.compressVideo(file, { 
          maxSizeMB: 4,
          quality: 0.7,
          onProgress: compressionProgress
        })
        
        console.log(`Auto-compression complete: ${fileSizeMB.toFixed(2)}MB → ${(fileToUpload.size / 1024 / 1024).toFixed(2)}MB`)
      } catch (compressionError) {
        console.error('Auto-compression failed, proceeding with original file:', compressionError)
        // Continue with original file if compression fails
      }
    }

    const finalFileSizeMB = fileToUpload.size / 1024 / 1024
    
    // Mobile-specific: Skip direct upload and use Netlify function
    const isMobile = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
    
    if (isMobile) {
      console.log('Mobile detected - compressing video for Netlify function upload')
      
      // Mobile-specific compression for Netlify function size limits
      let mobileFile = fileToUpload
      const originalSizeMB = fileToUpload.size / 1024 / 1024
      
      if (originalSizeMB > 4) {
        console.log(`Mobile file too large (${originalSizeMB.toFixed(2)}MB), compressing...`)
        try {
          const compressionProgress = (progress) => {
            if (onProgress) onProgress(20 + (progress * 0.2)) // 20-40% for compression
          }
          
          mobileFile = await this.compressVideo(fileToUpload, { 
            maxSizeMB: 3.5, // Target 3.5MB to stay under 6MB Netlify limit when base64 encoded
            quality: 0.5, // Lower quality for mobile
            maxWidth: 1280,
            maxHeight: 720,
            onProgress: compressionProgress
          })
          
          const compressedSizeMB = mobileFile.size / 1024 / 1024
          console.log(`Mobile compression: ${originalSizeMB.toFixed(2)}MB → ${compressedSizeMB.toFixed(2)}MB`)
        } catch (compressionError) {
          console.error('Mobile compression failed:', compressionError)
          // Continue with original file if compression fails
        }
      }
      
      try {
        return await this.uploadViaNetlifyFunction(mobileFile, (progress) => {
          if (onProgress) onProgress(40 + (progress * 0.6)) // 40-100% for upload
        })
      } catch (netlifyError) {
        console.error('Mobile Netlify function upload failed:', netlifyError)
        throw new Error(`Mobile upload failed: ${netlifyError.message}`)
      }
    }
    
    // Use proxy for smaller files (original or compressed) on desktop
    const shouldUseProxy = finalFileSizeMB < 5

    if (shouldUseProxy) {
      try {
        console.log('Attempting upload via proxy...')
        return await this.uploadViaProxy(uploadUrl, fileToUpload, (progress) => {
          if (onProgress) onProgress(30 + (progress * 0.7)) // 30-100% for upload
        })
      } catch (proxyError) {
        console.error('Proxy upload failed:', proxyError)
        console.log('Proxy failed, trying direct upload...')
        // fall through to direct upload attempt below
      }
    } else {
      console.log('Skipping proxy for large file, uploading directly to Azure...')
    }

    try {
      if (onProgress) onProgress(10)
      
      // Generate upload URL if not provided
      let actualUploadUrl = uploadUrl
      let generatedUploadData = null
      if (!actualUploadUrl) {
        console.log('Generating upload URL for direct upload...')
        const fileExtension = this.getFileExtension(fileToUpload.name)
        generatedUploadData = await this.generateUploadUrl(fileExtension)
        actualUploadUrl = generatedUploadData.url
        console.log('Generated upload URL for direct upload')
      }
      
      if (onProgress) onProgress(30)
      
      // Enhanced headers and timeout for large files
      const controller = new AbortController()
      const uploadFileSizeMB = fileToUpload.size / 1024 / 1024
      const timeoutMinutes = Math.max(3, Math.ceil(uploadFileSizeMB / 5)) // 1 min per 5MB, min 3 min
      const timeoutMs = timeoutMinutes * 60 * 1000
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
      
      console.log(`File upload: ${uploadFileSizeMB.toFixed(1)}MB with ${timeoutMinutes} minute timeout`)
      
      const response = await fetch(actualUploadUrl, {
        method: 'PUT',
        headers: {
          'x-ms-blob-type': 'BlockBlob',
          'Content-Type': fileToUpload.type || 'application/octet-stream',
          // Remove Content-Length - browser sets this automatically
          // Remove x-ms-version - let Azure use default
        },
        body: fileToUpload,
        signal: controller.signal
      })
      
      clearTimeout(timeoutId)

      console.log(`Direct upload response: ${response.status} ${response.statusText}`)

      if (response.ok) {
        console.log('Direct upload successful!')
        if (onProgress) onProgress(100)
        // Return the upload data so job can be created
        if (generatedUploadData) {
          return { uploadData: generatedUploadData }
        }
        return
      } else {
        const errorText = await response.text().catch(() => 'No error text available')
        console.error(`Direct upload failed: ${response.status} ${response.statusText}`)
        console.error(`Azure error response:`, errorText)
        console.error(`Upload URL:`, actualUploadUrl)
        console.error(`File details:`, { name: fileToUpload.name, size: fileToUpload.size, type: fileToUpload.type })
        throw new Error(`Direct upload failed: ${response.status} ${response.statusText} - ${errorText}`)
      }
      
    } catch (directError) {
      console.error('Direct upload failed:', directError)
      
      // Check if this is a CORS error
      const isCorsError = directError.message.includes('CORS') || 
                         directError.message.includes('Access to fetch') ||
                         directError.name === 'TypeError' && directError.message.includes('Failed to fetch')
      
      if (isCorsError) {
        console.log('CORS error detected, trying alternative upload methods...')
        
        // For CORS issues, try a different approach based on file size
        const fileSizeMB = file.size / 1024 / 1024
        const base64SizeMB = fileSizeMB * 1.33 // Base64 encoding overhead
        if (base64SizeMB < 5.5) { // Account for Netlify function 6MB limit
          try {
            console.log('Attempting Netlify function upload as CORS fallback...')
            return await this.uploadViaNetlifyFunction(file, onProgress)
          } catch (netlifyError) {
            console.error('Netlify function upload also failed:', netlifyError)
            throw new Error(`Upload failed: CORS restrictions prevent direct upload and server-side fallback failed. File size: ${fileSizeMB.toFixed(1)}MB (base64: ${base64SizeMB.toFixed(1)}MB). Error: ${netlifyError.message}`)
          }
        } else {
          // For large files, try compression first
          try {
            console.log('Large file detected, attempting compression...')
            const compressionProgress = (progress) => {
              if (onProgress) onProgress(20 + (progress * 0.4)) // 20-60% for compression
            }
            
            const compressedFile = await this.compressVideo(file, { 
              maxSizeMB: 4,
              quality: 0.7,
              onProgress: compressionProgress
            })
            
            console.log(`Compression successful, uploading compressed file...`)
            return await this.uploadViaNetlifyFunction(compressedFile, (progress) => {
              if (onProgress) onProgress(60 + (progress * 0.4)) // 60-100% for upload
            })
            
          } catch (compressionError) {
            console.error('Video compression failed:', compressionError)
            throw new Error(`Upload failed: File too large (${fileSizeMB.toFixed(1)}MB) and compression failed. Error: ${compressionError.message}. Please try a smaller file.`)
          }
        }
      }
      
      // Provide specific error messages for other issues
      if (directError.name === 'AbortError') {
        const fileSizeMB = file.size / 1024 / 1024
        const timeoutMinutes = Math.max(3, Math.ceil(fileSizeMB / 5))
        throw new Error(`Upload timed out after ${timeoutMinutes} minutes. Large files (${fileSizeMB.toFixed(1)}MB) require a stable connection. Please try again or use a smaller file.`)
      }
      
      // For other errors, provide more context
      const fileSizeMB = file.size / 1024 / 1024
      if (fileSizeMB > 50) {
        throw new Error(`Upload failed: File too large (${fileSizeMB.toFixed(1)}MB). Files over 50MB are not supported. Please compress your video.`)
      } else if (fileSizeMB > 20) {
        throw new Error(`Upload failed: Large file upload error (${fileSizeMB.toFixed(1)}MB). This may be due to network issues or server limitations. Error: ${directError.message}`)
      } else {
        throw new Error(`Upload failed: Direct upload failed (${directError.message})`)
      }
    }
  }

  async compressVideo(file, options = {}) {
    console.log(`Starting video compression for ${file.name} (${(file.size / 1024 / 1024).toFixed(2)}MB)`)
    
    const {
      maxSizeMB = 4, // Target max size for Netlify functions
      quality = 0.6, // Video quality (0.1 to 1.0)
      maxWidth = 1280, // Max video width
      maxHeight = 720, // Max video height
      onProgress = null
    } = options

    return new Promise((resolve, reject) => {
      try {
        const video = document.createElement('video')
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        
        video.onloadedmetadata = () => {
          // Calculate optimal dimensions
          let { videoWidth, videoHeight } = video
          const aspectRatio = videoWidth / videoHeight
          
          if (videoWidth > maxWidth) {
            videoWidth = maxWidth
            videoHeight = maxWidth / aspectRatio
          }
          
          if (videoHeight > maxHeight) {
            videoHeight = maxHeight
            videoWidth = maxHeight * aspectRatio
          }
          
          canvas.width = videoWidth
          canvas.height = videoHeight
          
          console.log(`Compressing video: ${video.videoWidth}x${video.videoHeight} → ${videoWidth}x${videoHeight}`)
          
          // Set up MediaRecorder for compression
          const stream = canvas.captureStream(30) // 30 FPS
          const mediaRecorder = new MediaRecorder(stream, {
            mimeType: 'video/webm;codecs=vp9',
            videoBitsPerSecond: this.calculateBitrate(videoWidth, videoHeight, quality)
          })
          
          const chunks = []
          mediaRecorder.ondataavailable = (event) => {
            chunks.push(event.data)
          }
          
          mediaRecorder.onstop = () => {
            const compressedBlob = new Blob(chunks, { type: 'video/webm' })
            const compressedSizeMB = compressedBlob.size / 1024 / 1024
            
            console.log(`Compression complete: ${(file.size / 1024 / 1024).toFixed(2)}MB → ${compressedSizeMB.toFixed(2)}MB`)
            
            // Create a new File object
            const compressedFile = new File([compressedBlob], 
              file.name.replace(/\.[^/.]+$/, '_compressed.webm'), {
              type: 'video/webm',
              lastModified: Date.now()
            })
            
            resolve(compressedFile)
          }
          
          mediaRecorder.onerror = (error) => {
            console.error('MediaRecorder error:', error)
            reject(new Error('Video compression failed'))
          }
          
          // Start recording
          mediaRecorder.start()
          
          // Play and draw video frames
          let frameCount = 0
          const totalFrames = Math.ceil(video.duration * 30) // Estimate based on 30 FPS
          
          const drawFrame = () => {
            if (video.ended || video.paused) {
              mediaRecorder.stop()
              return
            }
            
            ctx.drawImage(video, 0, 0, videoWidth, videoHeight)
            frameCount++
            
            if (onProgress && totalFrames > 0) {
              const progress = Math.min((frameCount / totalFrames) * 100, 100)
              onProgress(progress)
            }
            
            requestAnimationFrame(drawFrame)
          }
          
          video.onplay = () => {
            drawFrame()
          }
          
          video.play()
        }
        
        video.onerror = (error) => {
          console.error('Video loading error:', error)
          reject(new Error('Failed to load video for compression'))
        }
        
        video.src = URL.createObjectURL(file)
        
      } catch (error) {
        console.error('Video compression setup error:', error)
        reject(error)
      }
    })
  }

  calculateBitrate(width, height, quality) {
    // Base bitrate calculation based on resolution and quality
    const pixels = width * height
    const baseRate = pixels * 0.1 // Base rate per pixel
    return Math.floor(baseRate * quality)
  }

  async uploadViaNetlifyFunction(file, onProgress) {
    console.log('Starting Netlify function upload for CORS fallback...')
    
    try {
          if (onProgress) onProgress(40)
          
          const base64Data = await this.fileToBase64(file)
          if (onProgress) onProgress(60)
          
          const fileExtension = this.getFileExtension(file.name)
          
          const response = await fetch('/.netlify/functions/upload-file', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              apiKey: this.apiKey,
              fileData: base64Data,
              fileExtension: fileExtension,
              fileName: file.name
            })
          })

          if (response.ok) {
            const result = await response.json()
        console.log('Netlify function upload successful!')
            if (onProgress) onProgress(100)
            return result
          } else {
            const errorText = await response.text()
        console.error('Netlify function upload failed:', errorText)
        throw new Error(`Netlify function upload failed: ${errorText}`)
      }
    } catch (error) {
      console.error('Netlify function upload error:', error)
      throw error
    }
  }

  async uploadViaProxy(uploadUrl, file, onProgress) {
    try {
      console.log('Uploading via proxy...')
      
      // Extract the path from the Azure URL
      const url = new URL(uploadUrl)
      const proxyPath = `/blob-upload${url.pathname}${url.search}`
      
      if (onProgress) onProgress(10)
      
      const response = await fetch(proxyPath, {
        method: 'PUT',
        headers: {
          'x-ms-blob-type': 'BlockBlob',
          'Content-Type': file.type || 'application/octet-stream',
        },
        body: file
      })
      
      console.log(`Proxy upload response: ${response.status} ${response.statusText}`)

      if (!response.ok) {
        const errorText = await response.text()
        console.error(`Proxy upload failed: ${errorText}`)
        throw new Error(`Failed to upload via proxy: ${response.status} ${response.statusText}`)
      }
      
      console.log('Proxy upload successful!')
      if (onProgress) onProgress(100)
      
    } catch (error) {
      console.error('Proxy upload failed:', error)
      throw error
    }
  }


  async createJob(blobName, title) {
    console.log(`=== MOBILE API DEBUG: Creating job ===`)
    console.log(`Blob Name: ${blobName}`)
    console.log(`Title: ${title}`)
    console.log(`API Base: ${API_BASE}`)
    console.log(`User Agent: ${navigator.userAgent}`)
    
    const url = `${API_BASE}/submit-job/`
    console.log(`Full URL: ${url}`)
    
    const requestBody = {
      blob_name: blobName,
      title: title,
      public: false,
      reconstruction_method: 'glomap',
      training_max_num_gaussians: 300000,
      training_num_steps: 10000
    }
    console.log(`Request body:`, requestBody)
    
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Api-Key ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      console.log(`Create job response: ${response.status} ${response.statusText}`)
      console.log(`Response headers:`, Object.fromEntries(response.headers.entries()))

      if (!response.ok) {
        const errorText = await response.text()
        console.error(`Create job failed: ${errorText}`)
        throw new Error(`Failed to create job: ${response.status} ${response.statusText} - ${errorText}`)
      }

      const data = await response.json()
      console.log('Job created successfully:', data)
      return data
    } catch (error) {
      console.error('=== MOBILE API DEBUG: createJob failed ===', error)
      console.error('Error details:', {
        message: error.message,
        name: error.name,
        stack: error.stack
      })
      throw error
    }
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

  async sendCompletionNotification(jobData, type = 'completion', errorMessage = null) {
    try {
      console.log(`Sending ${type} notification for job ${jobData.jobId}`);
      
      const notificationData = {
        jobId: jobData.jobId,
        fileName: jobData.fileName,
        fileSize: jobData.fileSize,
        uploadTime: jobData.uploadTime,
        userAgent: navigator.userAgent,
        type: type,
        splatUrl: jobData.splatUrl,
        processingTime: jobData.processingTime,
        errorMessage: errorMessage
      };

      const response = await fetch('/.netlify/functions/send-notification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(notificationData)
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`Notification API Error: ${errorText}`);
        throw new Error(`Failed to send notification: ${response.status} ${response.statusText}`);
      }

      const result = await response.json();
      console.log('Notification sent successfully:', result);
      return result;
    } catch (error) {
      console.error('Failed to send completion notification:', error);
      throw error;
    }
  }

  // Enhanced method to get PLY data as blob for viewer loading with explicit proxy usage
  async getPlyBlob(jobId) {
    try {
      console.log(`Getting PLY blob for job ${jobId} via server proxy`)
      
      // First check if the job has completed
      try {
        const jobStatus = await this.checkJobStatus(jobId)
        console.log(`Job status for ${jobId}:`, jobStatus)
        
        if (jobStatus.status !== 'finished') {
          throw new Error(`Job not ready for download. Status: ${jobStatus.status}`)
        }
      } catch (statusError) {
        console.warn(`Could not check job status:`, statusError.message)
        // Continue anyway - maybe the status endpoint is different
      }
      
      // Try different endpoint formats - the API might expect a different URL structure
      let response
      // The Netlify redirect already adds /api/v1/ prefix, so we just need the job path
      // Our /api/* gets redirected to https://vid2scene.com/api/v1/:splat
      const possibleEndpoints = [
        `${API_BASE}/jobs/${jobId}/download/ply/`,              // Correct: Netlify adds v1 prefix
        `${API_BASE}/jobs/${jobId}/download/spz/`,              // Alternative: SPZ format  
        `${API_BASE}/jobs/${jobId}/download/ply/scene.ply`,     // With filename
        `${API_BASE}/jobs/${jobId}/ply/`,                       // Simplified path
        `${API_BASE}/jobs/${jobId}/splat/ply/`                  // Alternative structure
      ]
      
      let lastError = null
      for (const endpoint of possibleEndpoints) {
        try {
          console.log(`Trying PLY endpoint: ${endpoint}`)
          response = await fetch(endpoint, {
            method: 'GET',
            headers: {
              'Authorization': `Api-Key ${this.apiKey}`,
              'Accept': 'application/octet-stream, */*',
              'Cache-Control': 'no-cache'
            },
            mode: 'cors',
            redirect: 'follow' // IMPORTANT: Follow 302 redirects to actual download URL
          })
          
          if (response.ok) {
            console.log(`Success with endpoint: ${endpoint}`)
            break
          } else {
            console.log(`Endpoint ${endpoint} failed: ${response.status}`)
            lastError = new Error(`Failed with ${response.status}`)
          }
        } catch (error) {
          console.log(`Endpoint ${endpoint} error:`, error.message)
          lastError = error
          continue
        }
      }

      console.log(`PLY download response: ${response.status} ${response.statusText}`)
      console.log('Response headers:', Object.fromEntries(response.headers.entries()))

      if (!response || !response.ok) {
        if (lastError) {
          console.error(`All PLY endpoints failed. Last error:`, lastError)
          throw new Error(`Failed to get PLY data from all endpoints: ${lastError.message}`)
        } else {
          const errorText = await response.text()
          console.error(`PLY download failed: ${response.status} ${response.statusText} - ${errorText}`)
          throw new Error(`Failed to get PLY data: ${response.status} ${response.statusText} - ${errorText}`)
        }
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
      
      // Use the API endpoint (Netlify adds v1 prefix automatically)
      const plyUrl = `${API_BASE}/jobs/${jobId}/download/ply/`
      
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

  getFileExtension(filename) {
    // Extract and normalize file extension to lowercase
    const extension = filename.split('.').pop().toLowerCase()
    console.log(`Normalized file extension: ${extension} (from: ${filename})`)
    return extension
  }

  async fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.readAsDataURL(file)
      reader.onload = () => {
        // Remove the data URL prefix (data:video/webm;base64,)
        const base64 = reader.result.split(',')[1]
        resolve(base64)
      }
      reader.onerror = (error) => {
        console.error('FileReader error:', error)
        reject(new Error('Failed to convert file to base64'))
      }
    })
  }
}

export const vid2sceneAPI = new Vid2SceneAPI()