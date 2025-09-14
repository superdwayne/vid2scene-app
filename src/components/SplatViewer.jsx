import React, { useState, useRef, useEffect } from 'react'
import { Eye, Download, X, RotateCcw, Upload, Loader2, TestTube, Play, ExternalLink } from 'lucide-react'
import { vid2sceneAPI } from '../services/api'

const SplatViewer = ({ jobId, apiKey, onClose }) => {
  const [isLoading, setIsLoading] = useState(true)
  const [loadingStatus, setLoadingStatus] = useState('Initializing 3D viewer...')
  const [error, setError] = useState('')
  const [viewerReady, setViewerReady] = useState(false)
  const [isTestMode, setIsTestMode] = useState(false)
  const [splatCount, setSplatCount] = useState(0)
  const [isDownloading, setIsDownloading] = useState(false)
  const [downloadStatus, setDownloadStatus] = useState('')

  const containerRef = useRef(null)
  const viewerRef = useRef(null)

  useEffect(() => {
    if (!containerRef.current || !apiKey || !jobId) return

    // Cleanup any existing viewer first to prevent ghosting
    if (viewerRef.current) {
      try {
        if (viewerRef.current.stop) {
          viewerRef.current.stop()
        }
        if (viewerRef.current.dispose) {
          viewerRef.current.dispose()
        }
        viewerRef.current = null
      } catch (e) {
        console.warn('Error disposing existing viewer:', e)
      }
    }

        // Clear the container to prevent visual artifacts
        if (containerRef.current) {
          containerRef.current.innerHTML = ''
          // Force a repaint to clear any lingering frame buffer artifacts
          containerRef.current.style.transform = 'translateZ(0)'
          containerRef.current.offsetHeight // Force reflow
          containerRef.current.style.transform = ''
        }

    const initViewer = async () => {
      try {
        setLoadingStatus('Loading GaussianSplats3D viewer...')
        
        // Set the API key for downloads
        if (apiKey) {
          vid2sceneAPI.setApiKey(apiKey)
        }
        
        // Import GaussianSplats3D library
        const GaussianSplats3D = await import('@mkkellogg/gaussian-splats-3d')
        
        // setLoadingStatus('Creating 3D viewer...')

        // Create the GaussianSplats3D viewer
        const viewer = new GaussianSplats3D.Viewer({
          rootElement: containerRef.current,
          selfDrivenMode: true,
          useBuiltInControls: true,
          // Better initial camera position - positioned to handle upside down splats
          initialCameraPosition: [0, -1, 3],
          initialCameraLookAt: [0, 0, 0],
          cameraUp: [0, -1, 0], // inverted up vector
          logLevel: GaussianSplats3D.LogLevel.Error, // Reduce logging
          
          // COMPLETELY DISABLE ALL LOADING UI
          showLoadingUI: false,
          loadingUIContainer: null,
          
          // Improved rendering settings to fix visual artifacts
          ignoreDevicePixelRatio: false,
          halfPrecisionCovariancesOnGPU: false,
          antialiased: true,
          sphericalHarmonicsChunk: 0,
          progressiveLoad: false,
          
          // Quality settings to reduce artifacts and prevent ghosting
          enableOptionalEffects: false,
          enableSIMDInSort: true,
          dynamicScene: false,
          renderMode: 0, // Standard render mode
          
          // Prevent ghosting/burning effects - Enhanced settings
          preserveDrawingBuffer: false, // Don't preserve buffer to prevent ghosting
          premultipliedAlpha: false,
          depth: true,
          stencil: false,
          clearColor: [0.0, 0.0, 0.0, 1.0], // Explicit black clear color
          clearDepth: 1.0,
          clearStencil: 0,
          
          // Additional WebGL context attributes to prevent artifacts
          contextAttributes: {
            preserveDrawingBuffer: false,
            premultipliedAlpha: false,
            alpha: true,
            depth: true,
            stencil: false,
            antialias: true,
            powerPreference: 'high-performance'
          },
          
          // Remove ALL progress callbacks
          onLoadProgress: () => {},
          onLoadComplete: () => {}
        })

        viewerRef.current = viewer

        // setLoadingStatus('Initializing viewer...')
        await viewer.init()

        // setLoadingStatus('Loading your Gaussian splat...')

        // Clear any existing scenes to prevent double loading/ghosting - Enhanced clearing
        try {
          if (viewer.clearSplatScenes) {
            viewer.clearSplatScenes()
            console.log('Cleared existing splat scenes')
          }
          
          // Comprehensive frame buffer clearing to prevent afterburner effects
          if (viewer.renderer) {
            const gl = viewer.renderer.getContext()
            if (gl) {
              // Multiple clear passes to ensure no residual data
              gl.clearColor(0.0, 0.0, 0.0, 1.0)
              gl.clearDepth(1.0)
              gl.clearStencil(0)
              gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
              
              // Force a second clear to eliminate any lingering artifacts
              gl.flush()
              gl.finish()
              gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
            }
            
            // Use Three.js renderer clear if available
            if (viewer.renderer.clear) {
              viewer.renderer.clear(true, true, true) // Clear color, depth, and stencil
            }
          }
        } catch (clearError) {
          console.warn('Could not clear existing scenes:', clearError)
        }

        try {
          // Try to load directly from Vid2Scene API
          if (apiKey && jobId) {
            console.log(`Attempting to load PLY from Vid2Scene API for job ${jobId}`)
            setLoadingStatus('Getting PLY file from Vid2Scene API...')
            
            try {
              // First, try to use a direct URL with .ply extension for format detection
              console.log('Trying direct URL approach with .ply extension...')
              setLoadingStatus('Loading PLY from API URL...')
              
              try {
                const plyUrl = await vid2sceneAPI.createPlyUrl(jobId)
                console.log(`Using PLY URL: ${plyUrl}`)
                
                // Test the URL first to see what we get
                const testResponse = await fetch(plyUrl, {
                  method: 'HEAD',
                  headers: { 'Authorization': `Api-Key ${apiKey}` }
                })
                console.log(`PLY URL test: ${testResponse.status} ${testResponse.statusText}`)
                
                 // Clear any existing scenes before adding new one - Enhanced clearing
                 if (viewer.clearSplatScenes) {
                   viewer.clearSplatScenes()
                 }
                 // Enhanced frame buffer clearing to prevent afterburner effects
                 if (viewer.renderer) {
                   const gl = viewer.renderer.getContext()
                   if (gl) {
                     gl.clearColor(0.0, 0.0, 0.0, 1.0)
                     gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
                     gl.flush()
                   }
                   if (viewer.renderer.clear) {
                     viewer.renderer.clear(true, true, true)
                   }
                 }
                 
                 await viewer.addSplatScene(plyUrl, {
                   showLoadingUI: false,
                   progressiveLoad: false,
                   splatAlphaRemovalThreshold: 1
                 })

                console.log('Successfully loaded PLY from direct URL!')
                setLoadingStatus('Your Vid2Scene Gaussian splat loaded successfully!')
                setIsTestMode(false)
                
                // Get splat count
                const scene = viewer.getSplatScene()
                if (scene && scene.getSplatCount) {
                  const count = scene.getSplatCount()
                  setSplatCount(count)
                  console.log(`Loaded ${count} Gaussian splats from direct URL`)
                }

              } catch (urlError) {
                console.error('Direct URL approach failed:', urlError)
                console.log('Direct URL approach failed, trying ArrayBuffer approach...')
                
                // Fallback to ArrayBuffer approach
                const blob = await vid2sceneAPI.getPlyBlob(jobId)
                console.log(`Retrieved PLY blob: ${blob.size} bytes, type: ${blob.type}`)
                
                // Validate that we got a proper PLY file
                const headerBytes = await blob.slice(0, 200).arrayBuffer()
                const headerText = new TextDecoder().decode(headerBytes)
                
                console.log('PLY file header:', headerText.substring(0, 100))
                
                if (!headerText.startsWith('ply\n') && !headerText.startsWith('ply\r\n')) {
                  console.error('Invalid PLY header:', headerText.substring(0, 50))
                  throw new Error('Downloaded file is not a valid PLY file - header check failed')
                }
                
                // Check if it has the required Gaussian Splat properties
                const hasGaussianProps = headerText.includes('property float x') && 
                                       headerText.includes('property float y') && 
                                       headerText.includes('property float z')
                
                if (!hasGaussianProps) {
                  console.error('PLY file missing required properties')
                  throw new Error('PLY file does not contain required Gaussian Splat properties')
                }
                
                console.log('PLY file validation passed')
                setLoadingStatus('Loading PLY data into 3D viewer...')
                
                console.log('Using ArrayBuffer approach to bypass blob URL format detection...')
                
                // Convert blob to ArrayBuffer for direct loading
                const arrayBuffer = await blob.arrayBuffer()
                console.log(`Converted to ArrayBuffer: ${arrayBuffer.byteLength} bytes`)
                
                // Try multiple approaches for PLY loading
                let plyLoaded = false
                
                // Approach 1: Try with ArrayBuffer and explicit format
                try {
                  console.log('Trying PLY with ArrayBuffer and explicit format...')
                  
                    // Clear any existing scenes first - Enhanced clearing
                    if (viewer.clearSplatScenes) {
                      viewer.clearSplatScenes()
                    }
                    // Enhanced frame buffer clearing to prevent afterburner effects
                    if (viewer.renderer) {
                      const gl = viewer.renderer.getContext()
                      if (gl) {
                        gl.clearColor(0.0, 0.0, 0.0, 1.0)
                        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
                        gl.flush()
                      }
                      if (viewer.renderer.clear) {
                        viewer.renderer.clear(true, true, true)
                      }
                    }
                  
                  await viewer.addSplatScenes([{
                    data: arrayBuffer,
                    format: 'ply', // Explicitly specify format
                    splatAlphaRemovalThreshold: 1,
                    showLoadingUI: false,
                    progressiveLoad: false
                  }])
                  plyLoaded = true
                  console.log('PLY loaded successfully with ArrayBuffer approach')
                } catch (arrayBufferError) {
                  console.log('ArrayBuffer approach failed:', arrayBufferError.message)
                  
                  // Approach 2: Try with single scene method
                  try {
                    console.log('Trying PLY with addSplatScene (single)...')
                    
                    // Create a temporary blob URL with .ply extension
                    const plyBlob = new Blob([arrayBuffer], { type: 'model/ply' })
                    const tempUrl = URL.createObjectURL(plyBlob)
                    
                    // Hack: create a fake URL that looks like it has a .ply extension
                    const fakeUrl = tempUrl + '#scene.ply'
                    
                    await viewer.addSplatScene(fakeUrl, {
                      splatAlphaRemovalThreshold: 1,
                      showLoadingUI: false,
                      progressiveLoad: false
                    })
                    
                    URL.revokeObjectURL(tempUrl)
                    plyLoaded = true
                    console.log('PLY loaded successfully with blob URL approach')
                  } catch (blobError) {
                    console.log('Blob URL approach also failed:', blobError.message)
                    
                    // Approach 3: Try with data URL
                    try {
                      console.log('Trying PLY with data URL...')
                      
                      const dataUrl = await vid2sceneAPI.createPlyDataUrl(jobId)
                      
                      await viewer.addSplatScene(dataUrl, {
                        splatAlphaRemovalThreshold: 1,
                        showLoadingUI: false,
                        progressiveLoad: false
                      })
                      
                      plyLoaded = true
                      console.log('PLY loaded successfully with data URL approach')
                    } catch (dataUrlError) {
                      console.log('Data URL approach also failed:', dataUrlError.message)
                      throw arrayBufferError
                    }
                  }
                }
                
                if (!plyLoaded) {
                  throw new Error('All PLY loading approaches failed')
                }
                
                console.log('Successfully loaded PLY using ArrayBuffer approach!')
                setLoadingStatus('Your Vid2Scene Gaussian splat loaded successfully!')
                setIsTestMode(false)
                
                // Get splat count
                const scene = viewer.getSplatScene()
                if (scene && scene.getSplatCount) {
                  const count = scene.getSplatCount()
                  setSplatCount(count)
                  console.log(`Loaded ${count} Gaussian splats from ArrayBuffer`)
                }
              }

            } catch (apiError) {
              console.error('All API loading approaches failed:', apiError)
              // NEW FALLBACK – try SPZ format from Vid2Scene API ---------------------------------
              try {
                console.log('Attempting to load SPZ instead of PLY…')
                setLoadingStatus('PLY failed – trying SPZ…')

                // Download the SPZ blob via our proxy
                const spzResponse = await vid2sceneAPI.getSplatData(jobId, 'spz')
                console.log(`SPZ Response: ${spzResponse.status} ${spzResponse.statusText}`)
                console.log('SPZ Response headers:', Object.fromEntries(spzResponse.headers.entries()))
                
                if (!spzResponse.ok) {
                  const errorText = await spzResponse.text()
                  console.log('SPZ Error response:', errorText)
                  throw new Error(`SPZ download failed: ${spzResponse.status} - ${errorText}`)
                }
                
                const spzBlob = await spzResponse.blob()
                console.log(`Retrieved SPZ blob: ${spzBlob.size} bytes, type: ${spzBlob.type}`)

                // Log first few bytes to see what we got
                const firstBytes = await spzBlob.slice(0, 50).arrayBuffer()
                const firstBytesArray = new Uint8Array(firstBytes)
                console.log('First 50 bytes of SPZ:', Array.from(firstBytesArray).map(b => b.toString(16).padStart(2, '0')).join(' '))

                const spzArrayBuffer = await spzBlob.arrayBuffer()

                // Try different format names for SPZ
                const formats = ['ksplat', 'spz', 'splat']
                let formatSuccess = false
                
                for (const format of formats) {
                  try {
                    console.log(`Trying SPZ with format: ${format}`)
                    
                    await viewer.addSplatScenes([
                      {
                        data: spzArrayBuffer,
                        format: format,
                        showLoadingUI: false,
                        progressiveLoad: false,
                        splatAlphaRemovalThreshold: 1
                      }
                    ])
                    
                    formatSuccess = true
                    console.log(`Successfully loaded SPZ with format: ${format}`)
                    break
                    
                  } catch (formatError) {
                    console.log(`Format ${format} failed:`, formatError.message)
                    continue
                  }
                }
                
                if (!formatSuccess) {
                  throw new Error('All SPZ format attempts failed')
                }

                console.log('Successfully loaded SPZ!')
                setLoadingStatus('Your Vid2Scene Gaussian splat (SPZ) loaded successfully!')
                setIsTestMode(false)

                // Update splat count if available
                const scene = viewer.getSplatScene()
                if (scene && scene.getSplatCount) {
                  const count = scene.getSplatCount()
                  setSplatCount(count)
                  console.log(`Loaded ${count} Gaussian splats from SPZ`)
                }

                return // <-- stop falling through to local test file
              } catch (spzError) {
                console.error('SPZ loading failed as well:', spzError)
              }
              // -------------------------------------------------------------------------

              // If SPZ also failed we rethrow to trigger fallback to test.ply
              throw apiError // Throw the error to trigger fallback to test.ply
            }

          } else {
            throw new Error('No API key or job ID provided')
          }

        } catch (apiError) {
          console.error('Failed to load from Vid2Scene API:', apiError)
          setLoadingStatus('API loading failed, trying local test file...')
          
          try {
            // Fallback to local test.ply file
            console.log('Loading local test.ply file...')
            setLoadingStatus('Loading test.ply from your project...')
            
            await viewer.addSplatScene('/test.ply', {
              showLoadingUI: false,
              progressiveLoad: false,
              splatAlphaRemovalThreshold: 1
            })

            console.log('Successfully loaded test.ply!')
            setIsTestMode(true)
            setLoadingStatus('Test PLY file loaded successfully!')
            
            // Get splat count
            const scene = viewer.getSplatScene()
            if (scene && scene.getSplatCount) {
              const count = scene.getSplatCount()
              setSplatCount(count)
              console.log(`Loaded ${count} Gaussian splats from test.ply`)
            }

          } catch (localError) {
            console.error('Failed to load local test.ply:', localError)
            setLoadingStatus('Local PLY failed, trying demo files...')
            
            // Final fallback to demo URLs
            const demoUrls = [
              'https://huggingface.co/datasets/dylanebert/3dgs/resolve/main/bonsai/point_cloud.ply'
            ]
            
            let demoLoaded = false
            for (const url of demoUrls) {
              try {
                console.log(`Trying demo URL: ${url}`)
                setLoadingStatus(`Trying demo: ${url.split('/').pop()}...`)
                
                await viewer.addSplatScene(url, {
                  showLoadingUI: false,
                  progressiveLoad: false
                })
                
                demoLoaded = true
                setIsTestMode(true)
                setSplatCount(50000) // Approximate
                break
                
              } catch (urlError) {
                console.warn(`Demo URL failed: ${url}`, urlError)
                continue
              }
            }
            
            if (!demoLoaded) {
              throw new Error('All loading methods failed')
            }
          }
        }

        // setLoadingStatus('Starting 3D rendering...')
        viewer.start()

        // FORCEFULLY REMOVE ANY LOADING UI ELEMENTS FROM THE DOM
        const removeLoadingUI = () => {
          const container = containerRef.current
          if (container) {
            // Remove any loading spinners, progress bars, or loading text
            const loadingElements = container.querySelectorAll('[class*="loading"], [class*="progress"], [class*="spinner"], [id*="loading"], [id*="progress"]')
            loadingElements.forEach(el => {
              el.style.display = 'none'
              el.remove()
            })
            
            // Also check for common loading UI patterns
            const commonLoadingSelectors = [
              '.loading', '.loader', '.spinner', '.progress', 
              '[class*="Loading"]', '[class*="Spinner"]', '[class*="Progress"]',
              'canvas + div', // Often loading UI is placed after canvas
            ]
            
            commonLoadingSelectors.forEach(selector => {
              try {
                const elements = container.querySelectorAll(selector)
                elements.forEach(el => {
                  if (el.textContent?.includes('ownload') || 
                      el.textContent?.includes('oading') || 
                      el.innerHTML?.includes('spinner') ||
                      el.innerHTML?.includes('progress')) {
                    el.style.display = 'none'
                    el.remove()
                  }
                })
              } catch (e) {
                // Ignore selector errors
              }
            })
          }
        }

        // Remove loading UI immediately and periodically
        removeLoadingUI()
        const loadingUIRemover = setInterval(removeLoadingUI, 100)

        // Wait for rendering to stabilize and auto-fit camera
        setTimeout(() => {
          clearInterval(loadingUIRemover) // Stop removing after setup
          // Auto-fit camera to the loaded splat
          try {
            const scene = viewer.getSplatScene()
            if (scene) {
              // Get the bounding box of the splat
              const boundingBox = scene.getBoundingBox()
              if (boundingBox) {
                console.log('Splat bounding box:', boundingBox)
                
                // Calculate optimal camera position based on bounding box
                const center = boundingBox.getCenter()
                const size = boundingBox.getSize()
                const maxDim = Math.max(size.x, size.y, size.z)
                
                // Position camera at a good distance to see the whole splat
                const distance = maxDim * 2.5
                const cameraPosition = [
                  center.x,
                  center.y - distance * 0.3, // Position below and look up (invert Y)
                  center.z + distance
                ]
                
                console.log('Setting camera position:', cameraPosition)
                console.log('Looking at:', [center.x, center.y, center.z])
                
                // Set the camera position and target with inverted up vector
                viewer.setCameraPositionAndTarget(
                  cameraPosition,
                  [center.x, center.y, center.z],
                  [0, -1, 0] // inverted up vector to fix upside down issue
                )
              }
            }
          } catch (autoFitError) {
            console.warn('Auto-fit camera failed:', autoFitError)
            // Fallback to manual reset
            if (viewer.resetCamera) {
              viewer.resetCamera()
            }
          }
          
          setViewerReady(true)
          setIsLoading(false)
          setLoadingStatus('3D Gaussian splat viewer ready!')
        }, 1500) // Give it a bit more time for the splat to fully load

      } catch (err) {
        console.error('Viewer setup failed:', err)
        setError(`Failed to initialize 3D viewer: ${err.message}`)
        setIsLoading(false)
      }
    }

    initViewer()

    return () => {
      // Comprehensive cleanup to prevent ghosting
      if (viewerRef.current) {
        try {
          // Stop rendering first
          if (viewerRef.current.stop) {
            viewerRef.current.stop()
          }
          
          // Clear any loaded scenes
          if (viewerRef.current.clearSplatScenes) {
            viewerRef.current.clearSplatScenes()
          }
          
          // Dispose the viewer
          if (viewerRef.current.dispose) {
            viewerRef.current.dispose()
          }
          
          viewerRef.current = null
        } catch (e) {
          console.warn('Error disposing viewer:', e)
        }
      }
      
      // Clear the container completely to remove any residual rendering and afterburner effects
      if (containerRef.current) {
        // Force WebGL context cleanup before clearing DOM
        const canvases = containerRef.current.querySelectorAll('canvas')
        canvases.forEach(canvas => {
          const gl = canvas.getContext('webgl') || canvas.getContext('webgl2')
          if (gl) {
            gl.clearColor(0.0, 0.0, 0.0, 1.0)
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
            gl.flush()
            gl.finish()
          }
        })
        
        containerRef.current.innerHTML = ''
        // Force repaint to eliminate any lingering visual artifacts
        containerRef.current.style.transform = 'translateZ(0)'
        containerRef.current.offsetHeight // Force reflow
        containerRef.current.style.transform = ''
      }
    }
  }, [apiKey, jobId])

  const resetCamera = () => {
    if (!viewerRef.current) return
    
    try {
      const viewer = viewerRef.current
      const scene = viewer.getSplatScene()
      
      if (scene) {
        // Get the bounding box and auto-fit camera
        const boundingBox = scene.getBoundingBox()
        if (boundingBox) {
          const center = boundingBox.getCenter()
          const size = boundingBox.getSize()
          const maxDim = Math.max(size.x, size.y, size.z)
          
          // Position camera at optimal distance
          const distance = maxDim * 2.5
          const cameraPosition = [
            center.x,
            center.y - distance * 0.3, // Position below and look up (invert Y)
            center.z + distance
          ]
          
          console.log('Reset camera - position:', cameraPosition, 'target:', [center.x, center.y, center.z])
          
          viewer.setCameraPositionAndTarget(
            cameraPosition,
            [center.x, center.y, center.z],
            [0, -1, 0] // inverted up vector to fix upside down issue
          )
          return
        }
      }
      
      // Fallback to built-in reset if auto-fit fails
      if (viewer.resetCamera) {
        viewer.resetCamera()
      }
    } catch (error) {
      console.warn('Camera reset failed:', error)
      // Final fallback
      if (viewerRef.current.resetCamera) {
        viewerRef.current.resetCamera()
      }
    }
  }

  const downloadSplat = async (format) => {
    if (!apiKey) {
      setError('API key required for downloading')
      return
    }

    if (isTestMode) {
      setError('Cannot download test files - this is a local demo file')
      return
    }

    try {
      setIsDownloading(true)
      setDownloadStatus(`Downloading ${format.toUpperCase()} file...`)
      
      await vid2sceneAPI.downloadFile(jobId, format)
      
      setDownloadStatus(`${format.toUpperCase()} file downloaded successfully!`)
      
      // Clear status after 3 seconds
      setTimeout(() => {
        setDownloadStatus('')
        setIsDownloading(false)
      }, 3000)
      
    } catch (err) {
      console.error(`Failed to download ${format}:`, err)
      setError(`Failed to download ${format} file: ${err.message}`)
      setIsDownloading(false)
      setDownloadStatus('')
    }
  }

  const openVid2Scene = () => {
    if (jobId) {
      window.open(`https://vid2scene.com/jobs/${jobId}`, '_blank')
    }
  }

  const testPlyDownload = async () => {
    if (!apiKey || !jobId) {
      console.log('No API key or job ID for testing')
      return
    }

    try {
      console.log('=== PLY Download Test ===')
      
      // Test the direct URL first
      try {
        const plyUrl = await vid2sceneAPI.createPlyUrl(jobId)
        console.log(`Testing PLY URL: ${plyUrl}`)
        
        const response = await fetch(plyUrl, {
          headers: { 'Authorization': `Api-Key ${apiKey}` }
        })
        
        console.log(`URL Response: ${response.status} ${response.statusText}`)
        console.log('Response headers:', Object.fromEntries(response.headers.entries()))
        
        if (response.ok) {
          const text = await response.text()
          console.log('First 200 chars from URL:', text.substring(0, 200))
        } else {
          const errorText = await response.text()
          console.log('URL Error response:', errorText)
        }
      } catch (urlError) {
        console.error('URL test failed:', urlError)
      }
      
      // Test blob download
      try {
        const blob = await vid2sceneAPI.getPlyBlob(jobId)
        console.log(`Downloaded blob: ${blob.size} bytes, type: ${blob.type}`)
        
        // Check if it's a valid PLY file
        const header = await blob.slice(0, 500).text()
        console.log('PLY Header from blob:', header)
        
        // Create a download for manual inspection
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `debug_${jobId}.ply`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        window.URL.revokeObjectURL(url)
        
        console.log('PLY file downloaded for inspection')
      } catch (blobError) {
        console.error('Blob download failed:', blobError)
      }
      
      // Test SPZ download
      try {
        console.log('=== SPZ Download Test ===')
        const spzResponse = await vid2sceneAPI.getSplatData(jobId, 'spz')
        console.log(`SPZ Response: ${spzResponse.status} ${spzResponse.statusText}`)
        
        if (spzResponse.ok) {
          const spzBlob = await spzResponse.blob()
          console.log(`Downloaded SPZ blob: ${spzBlob.size} bytes, type: ${spzBlob.type}`)
          
          // Download SPZ for inspection
          const url = window.URL.createObjectURL(spzBlob)
          const a = document.createElement('a')
          a.href = url
          a.download = `debug_${jobId}.spz`
          document.body.appendChild(a)
          a.click()
          document.body.removeChild(a)
          window.URL.revokeObjectURL(url)
          
          console.log('SPZ file downloaded for inspection')
        } else {
          const errorText = await spzResponse.text()
          console.log('SPZ Error response:', errorText)
        }
      } catch (spzError) {
        console.error('SPZ download failed:', spzError)
      }
      
    } catch (error) {
      console.error('Download test failed:', error)
    }
  }

  if (error) {
    return (
      <div className="splat-viewer-overlay">
        <div className="splat-viewer-container">
          <div className="viewer-header">
            <h2>3D Gaussian Splat Viewer</h2>
            <button className="close-btn" onClick={onClose}>
              <X className="icon" />
            </button>
          </div>
          <div className="viewer-error" style={{
            textAlign: 'center',
            padding: '60px 40px',
            color: 'white'
          }}>
            <p style={{ color: '#ef4444', marginBottom: '30px' }}>{error}</p>
            <div style={{ marginBottom: '30px' }}>
              <button className="btn secondary" onClick={() => setError('')} style={{ marginRight: '15px' }}>
                Dismiss
              </button>
              <button className="btn secondary" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="splat-viewer-overlay">
      <div className="splat-viewer-container">
        <div className="viewer-header">
          <h2>
            <Eye className="icon" />
            3D Gaussian Splat Viewer
            {viewerReady && <Play className="icon" style={{ color: '#4ade80', marginLeft: '10px' }} />}
          </h2>
          <div className="viewer-actions">
            <button 
              className="btn icon-btn" 
              onClick={resetCamera}
              title="Reset Camera"
              disabled={!viewerReady}
              style={{ opacity: viewerReady ? 1 : 0.5 }}
            >
              <RotateCcw className="icon" />
              Reset
            </button>
            <button 
              className="btn icon-btn" 
              onClick={() => downloadSplat('ply')}
              title="Download PLY File"
              disabled={!apiKey || isTestMode || isDownloading}
              style={{ opacity: (apiKey && !isTestMode && !isDownloading) ? 1 : 0.5 }}
            >
              <Download className="icon" />
              PLY
            </button>
            <button 
              className="btn icon-btn" 
              onClick={() => downloadSplat('spz')}
              title="Download SPZ File"
              disabled={!apiKey || isTestMode || isDownloading}
              style={{ opacity: (apiKey && !isTestMode && !isDownloading) ? 1 : 0.5 }}
            >
              <Download className="icon" />
              SPZ
            </button>
            <button 
              className="btn icon-btn" 
              onClick={openVid2Scene}
              title="Open on Vid2Scene.com"
              disabled={isTestMode}
              style={{ opacity: !isTestMode ? 1 : 0.5 }}
            >
              <ExternalLink className="icon" />
            </button>
            <button className="close-btn" onClick={onClose}>
              <X className="icon" />
            </button>
          </div>
        </div>

        <div className="viewer-content">
          <div 
            ref={containerRef}
            className="splat-canvas-container"
            style={{ 
              width: '100%', 
              height: '100%',
              position: 'relative',
              backgroundColor: '#000',
              border: viewerReady ? 'none' : '2px dashed #444'
            }}
          />
          
          

          {downloadStatus && (
            <div className="viewer-message" style={{
              position: 'absolute',
              top: '20px',
              right: '20px',
              background: 'rgba(0,0,0,0.8)',
              color: '#4ade80',
              padding: '15px 20px',
              borderRadius: '8px',
              fontSize: '14px'
            }}>
              {downloadStatus}
            </div>
          )}
        </div>

        <div className="viewer-controls">
          <div className="control-group">
            <span>Controls:</span>
            <small>Left Mouse: Orbit | Right Mouse: Pan | Wheel: Zoom</small>
          </div>
          {splatCount > 0 && (
            <div className="control-group">
              <span>Splats: {splatCount.toLocaleString()}</span>
            </div>
          )}
          <div className="control-group">
            <span>Status:</span>
            <small style={{ color: viewerReady ? '#4ade80' : '#fbbf24' }}>
              {viewerReady 
                ? (isTestMode ? 'Test PLY loaded!' : 'Your Vid2Scene splat is ready!') 
                : 'Loading...'
              }
            </small>
          </div>
          <div className="control-group">
            <span>Source:</span>
            <small>
              {isTestMode ? 'Local test.ply file' : 'Vid2Scene API (Multiple Methods)'}
            </small>
          </div>
          <div className="control-group">
            <span>Engine:</span>
            <small>GaussianSplats3D (Three.js)</small>
          </div>
          <div className="control-group">
            <span>File:</span>
            <small style={{ color: '#60a5fa' }}>
              {isTestMode ? '/public/test.ply' : `Vid2Scene Job ${jobId}`}
            </small>
          </div>
          {isDownloading && (
            <div className="control-group">
              <span>Download:</span>
              <small style={{ color: '#60a5fa' }}>
                {downloadStatus}
              </small>
            </div>
          )}
          <div className="control-group">
            <span>API Key:</span>
            <small style={{ color: '#60a5fa' }}>
              {apiKey ? `${apiKey.substring(0, 8)}...${apiKey.substring(apiKey.length - 4)}` : 'None'}
            </small>
          </div>
          <div className="control-group">
            <span>Loading:</span>
            <small style={{ color: '#4ade80' }}>
              Multiple format attempts with validation
            </small>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SplatViewer