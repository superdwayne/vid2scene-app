import React, { useState } from 'react'
import { Plus, Settings, Info, RotateCcw, Upload } from 'lucide-react'
import VideoRecorder from './VideoRecorder'
import InfoModal from './InfoModal'
import { vid2sceneAPI } from '../services/api'

const CameraPage = ({ 
  selectedFile, 
  setSelectedFile, 
  addLog,
  onGoToAdmin,
  apiKey,
  isUploading,
  setIsUploading,
  setCurrentJob,
  setJobStatus,
  setError,
  setSuccess,
  clearMessages
}) => {
  const [showRecorder, setShowRecorder] = useState(false)
  const [showInfoModal, setShowInfoModal] = useState(false)
  const [videoDuration, setVideoDuration] = useState(null)
  const [uploadCompleted, setUploadCompleted] = useState(false)
  const [showThankYouPopup, setShowThankYouPopup] = useState(false)
  const [showApiKeyInput, setShowApiKeyInput] = useState(false)
  const [tempApiKey, setTempApiKey] = useState('')

  const handleStartRecording = () => {
    setShowRecorder(true)
    addLog('Starting camera recording from main interface')
  }

  const getVideoDuration = (file) => {
    return new Promise((resolve) => {
      const video = document.createElement('video')
      video.preload = 'metadata'
      video.muted = true // Important for mobile browsers
      video.playsInline = true // Important for iOS
      video.crossOrigin = 'anonymous' // Help with CORS issues
      
      let resolved = false
      
      const resolveOnce = (value) => {
        if (!resolved) {
          resolved = true
          cleanup()
          resolve(value)
        }
      }
      
      // Mobile-specific event handlers
      const handleLoadedMetadata = () => {
        try {
          const duration = video.duration
          console.log('Video duration detected:', duration)
          
          // Check if duration is valid and finite
          if (isNaN(duration) || !isFinite(duration) || duration <= 0 || duration === Infinity) {
            console.warn('Invalid video duration (Infinity/NaN), trying alternative method')
            // Try to get duration from file size estimation (more accurate for webm)
            // WebM files are typically 0.5-2MB per second depending on quality
            const estimatedDuration = Math.max(1, Math.floor(file.size / (512 * 1024))) // Rough estimate: 512KB per second
            console.log('Using estimated duration:', estimatedDuration)
            resolveOnce(estimatedDuration)
          } else {
            console.log('Valid duration found:', duration)
            resolveOnce(Math.round(duration))
          }
        } catch (error) {
          console.error('Error getting video duration:', error)
          resolveOnce(null)
        }
      }
      
      const handleCanPlay = () => {
        // Fallback for mobile browsers that don't trigger loadedmetadata
        if (video.duration && !isNaN(video.duration) && video.duration > 0 && video.duration !== Infinity) {
          console.log('Duration from canplay event:', video.duration)
          resolveOnce(Math.round(video.duration))
        }
      }
      
      const handleLoadedData = () => {
        // Another fallback event
        if (video.duration && !isNaN(video.duration) && video.duration > 0 && video.duration !== Infinity) {
          console.log('Duration from loadeddata event:', video.duration)
          resolveOnce(Math.round(video.duration))
        }
      }
      
      const handleError = () => {
        console.error('Error loading video metadata')
        resolveOnce(null)
      }
      
      const cleanup = () => {
        video.removeEventListener('loadedmetadata', handleLoadedMetadata)
        video.removeEventListener('canplay', handleCanPlay)
        video.removeEventListener('loadeddata', handleLoadedData)
        video.removeEventListener('error', handleError)
        if (video.src) {
          window.URL.revokeObjectURL(video.src)
        }
      }
      
      // Add event listeners
      video.addEventListener('loadedmetadata', handleLoadedMetadata)
      video.addEventListener('canplay', handleCanPlay)
      video.addEventListener('loadeddata', handleLoadedData)
      video.addEventListener('error', handleError)
      
      // Set timeout to prevent hanging
      setTimeout(() => {
        if (!resolved) {
          console.warn('Video metadata loading timeout, using fallback')
          // Use file size estimation as final fallback
          const estimatedDuration = Math.max(1, Math.floor(file.size / (512 * 1024)))
          console.log('Using timeout fallback duration:', estimatedDuration)
          resolveOnce(estimatedDuration)
        }
      }, 2000) // Reduced timeout for mobile
      
      try {
        video.src = URL.createObjectURL(file)
        // Force load on mobile
        video.load()
      } catch (error) {
        console.error('Error creating object URL:', error)
        resolveOnce(null)
      }
    })
  }

  const formatDuration = (seconds) => {
    // Handle null/undefined/NaN cases
    if (seconds === null || seconds === undefined || isNaN(seconds)) {
      return '--:--'
    }
    
    // Ensure we have a valid number
    const validSeconds = Math.max(0, Math.floor(seconds))
    const mins = Math.floor(validSeconds / 60)
    const secs = validSeconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  const handleRecordingComplete = async (recordedFile) => {
    // Create a more descriptive filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const newFile = new File([recordedFile], `vid2scene-capture-${timestamp}.webm`, {
      type: recordedFile.type,
      lastModified: recordedFile.lastModified
    })
    
    // Get video duration
    try {
      const duration = await getVideoDuration(newFile)
      setVideoDuration(duration)
    } catch (error) {
      console.error('Error getting video duration:', error)
      setVideoDuration(null)
    }
    
    setSelectedFile(newFile)
    setShowRecorder(false)
    addLog(`Recorded new video: ${newFile.name}`)
  }

  const handleRecordingCancel = () => {
    setShowRecorder(false)
    addLog('Recording cancelled')
  }

  const handleUseForSplatting = async () => {
    console.log('=== MOBILE DEBUG: handleUseForSplatting called ===')
    
    // Auto-set API key for mobile users
    const isMobile = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
    const effectiveApiKey = isMobile ? 'yXL3FOrB.nyL7tGA37VD580stcJs6P8AWcFLc7v1C' : (apiKey || window.tempApiKey)
    
    // Debug API key
    console.log('Using API key:', effectiveApiKey ? `${effectiveApiKey.substring(0, 8)}...` : 'None')
    
    console.log('Device Type:', isMobile ? 'Mobile' : 'Desktop')
    console.log('API Key:', effectiveApiKey ? 'Present' : 'Missing')
    console.log('Selected File:', selectedFile ? selectedFile.name : 'Missing')
    console.log('File Size:', selectedFile ? `${(selectedFile.size / 1024 / 1024).toFixed(2)} MB` : 'N/A')
    console.log('User Agent:', navigator.userAgent)
    console.log('Network Status:', navigator.onLine ? 'Online' : 'Offline')
    console.log('Connection Type:', navigator.connection ? navigator.connection.effectiveType : 'Unknown')
    
    if (!effectiveApiKey || !selectedFile) {
      const missingItems = []
      if (!effectiveApiKey) missingItems.push('API key')
      if (!selectedFile) missingItems.push('video file')
      console.log('Missing items:', missingItems)
      
      
      setError(`Please provide: ${missingItems.join(', ')}`)
      return
    }

    console.log('Starting upload process...')
    setIsUploading(true)
    setUploadCompleted(false)
    setError('')
    clearMessages()
    addLog('Starting upload and processing...')

    try {
      // Initialize API with key
      console.log('Setting API key...')
      vid2sceneAPI.setApiKey(effectiveApiKey)

      // Upload file
      console.log('Starting file upload...')
      addLog('Starting upload process...')
      
      const progressCallback = (progress) => {
        console.log(`Upload progress: ${progress}%`)
        addLog(`Upload progress: ${progress}%`)
      }
      
      // Add mobile-specific debugging
      console.log('About to call vid2sceneAPI.uploadFile...')
      console.log('File details:', {
        name: selectedFile.name,
        size: selectedFile.size,
        type: selectedFile.type,
        lastModified: selectedFile.lastModified
      })
      
      const result = await vid2sceneAPI.uploadFile(null, selectedFile, progressCallback)
      console.log('Upload result:', result)
      addLog('File uploaded successfully')
      
      // Create processing job
      console.log('Creating job...')
      addLog('Creating processing job...')
      const jobData = await vid2sceneAPI.createJob(result.uploadData.blob_name, selectedFile.name)
      console.log('Job created:', jobData)
      
      setCurrentJob(jobData)
      setJobStatus(jobData)
      addLog(`Job created with ID: ${jobData.job_id}`)
      setSuccess('Upload complete! Processing started. Go to Admin Panel to monitor progress.')
      
      // Mark upload as completed
      console.log('Marking upload as completed...')
      setUploadCompleted(true)
      
      // Send email notification
      console.log('Sending email notification...')
      try {
        await fetch('/.netlify/functions/send-notification', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            jobId: jobData.job_id,
            fileName: selectedFile.name,
            fileSize: selectedFile.size,
            uploadTime: new Date().toISOString(),
            userAgent: navigator.userAgent
          })
        })
        console.log('Email notification sent successfully')
      } catch (emailError) {
        console.error('Failed to send email notification:', emailError)
        // Don't fail the upload if email fails
      }

      // Show thank you popup
      console.log('Showing thank you popup...')
      setShowThankYouPopup(true)

      // Auto-navigate back to home screen after delay
      setTimeout(() => {
        console.log('Auto-navigating back to home...')
        setShowThankYouPopup(false)
        // Reset to home state
        setSelectedFile(null)
        setVideoDuration(null)
        setUploadCompleted(false)
      }, 5000)

    } catch (err) {
      console.error('=== MOBILE DEBUG: Upload process failed ===', err)
      console.error('Error details:', {
        message: err.message,
        stack: err.stack,
        name: err.name,
        cause: err.cause
      })
      
      // Mobile-specific error alert
      if (/Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)) {
        alert(`❌ MOBILE UPLOAD ERROR: ${err.message}`)
        
      }
      
      // Check if it's a network error
      if (err.message.includes('fetch') || err.message.includes('network') || err.message.includes('CORS')) {
        console.error('Network-related error detected')
        setError(`Network error: ${err.message}. Please check your internet connection.`)
      } else {
        setError(`Upload failed: ${err.message}`)
      }
      
      addLog(`Error: ${err.message}`)
    } finally {
      console.log('Setting isUploading to false')
      setIsUploading(false)
    }
  }

  const handleRecordAgain = () => {
    setSelectedFile(null)
    setVideoDuration(null)
    setUploadCompleted(false)
    setShowThankYouPopup(false)
    setShowRecorder(true)
    addLog('Starting new recording session')
  }

  if (showRecorder) {
    return (
      <VideoRecorder 
        onRecordingComplete={handleRecordingComplete}
        onRecordingCancel={handleRecordingCancel}
      />
    )
  }

  return (
    <div className="camera-page">
      {/* Top Bar */}
      <div className="camera-top-bar">
        <button 
          className="top-btn info-btn" 
          onClick={() => setShowInfoModal(true)}
          title="About Vid2Scene"
        >
          <img src="/i.png" alt="Info" className="custom-icon" />
        </button>
        <button 
          className="top-btn admin-btn" 
          onClick={onGoToAdmin}
          title="Admin Panel"
        >
          <Settings size={20} />
        </button>
      </div>

      {/* Main Camera Interface */}
      <div className="camera-main">
        <div className="camera-viewfinder">
          <div className="camera-content">
            <div className="brand-area">
              <img src="/ndsm-ar.png" alt="NDSM archive" className="brand-logo" />
            </div>

            {selectedFile && (
              <div className="file-preview">
                <div className="file-indicator">
                  <span className="file-icon">📹</span>
                  <div className="file-details">
                    <span className="file-name">{selectedFile.name}</span>
                    <div className="file-stats">
                      <span className="file-duration">Duration: {formatDuration(videoDuration)}</span>
                      <span className="file-size">Size: {(selectedFile.size / 1024 / 1024).toFixed(2)} MB</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>

        {/* Bottom Controls */}
        <div className="camera-controls">
          <div className="camera-button-area">
            {!selectedFile && (
              <button 
                className="camera-shutter" 
                onClick={handleStartRecording}
                title="Start Recording"
              >
                <img src="/+.png" alt="Record" className="custom-shutter-icon" />
              </button>
            )}
          </div>

          {selectedFile && (
            <div className="video-actions">
              <button 
                className={`btn primary ${uploadCompleted ? 'upload-success' : 'upload-btn'}`}
                onClick={uploadCompleted ? null : handleUseForSplatting}
                disabled={isUploading || uploadCompleted}
              >
                {uploadCompleted ? (
                  <>
                    <span className="success-icon">✓</span>
                    Successful Upload!
                  </>
                ) : (
                  <>
                    <Upload className="icon" />
                    {isUploading ? 'Processing...' : 'Process Now'}
                  </>
                )}
              </button>
              
              <div className="secondary-actions">
                <button 
                  className="btn secondary" 
                  onClick={handleRecordAgain}
                >
                  <RotateCcw className="icon" />
                  Record Again
                </button>
              </div>
              
            </div>
          )}
        </div>
      </div>

      {/* Info Modal */}
      <InfoModal 
        isOpen={showInfoModal}
        onClose={() => setShowInfoModal(false)}
      />

      {/* Thank You Popup */}
      {showThankYouPopup && (
        <div className="thank-you-popup-overlay">
          <div className="thank-you-popup">
              <div className="thank-you-content">
                <img src="/ndsm-ar.png" alt="NDSM Archive" className="thank-you-logo" />
                <h3>Thank You!</h3>
                <p>Thank you for your contribution to the NDSM archive project</p>
                <div className="thank-you-footer">
                  <span>NDSM Archive</span>
                </div>
              </div>
          </div>
        </div>
      )}

      {/* API Key Input Modal */}
      {showApiKeyInput && (
        <div className="api-key-modal-overlay" onClick={() => setShowApiKeyInput(false)}>
          <div className="api-key-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Enter API Key</h3>
            <p>Please enter your vid2scene API key to process videos:</p>
            <input
              type="text"
              value={tempApiKey}
              onChange={(e) => setTempApiKey(e.target.value)}
              placeholder="Enter your API key..."
              className="api-key-input"
            />
            <div className="api-key-actions">
              <button 
                className="btn secondary" 
                onClick={() => setShowApiKeyInput(false)}
              >
                Cancel
              </button>
              <button 
                className="btn primary" 
                onClick={() => {
                  if (tempApiKey.trim()) {
                    // Temporarily set API key for this session
                    // In a real app, you'd save this properly
                    window.tempApiKey = tempApiKey.trim()
                    setShowApiKeyInput(false)
                    setTempApiKey('')
                    // Trigger upload with temp API key
                    handleUseForSplatting()
                  }
                }}
                disabled={!tempApiKey.trim()}
              >
                Save & Process
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CameraPage
