import React, { useState, useRef, useCallback, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Camera, Square, Play, Pause, RotateCcw, Download } from 'lucide-react'

const VideoRecorder = ({ onRecordingComplete, onRecordingCancel }) => {
  const [isRecording, setIsRecording] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [recordedBlob, setRecordedBlob] = useState(null)
  const [recordingTime, setRecordingTime] = useState(0)
  const [isPreview, setIsPreview] = useState(false)
  const [hasPermission, setHasPermission] = useState(null)
  const [isStartingRecording, setIsStartingRecording] = useState(false)
  const [portalContainer, setPortalContainer] = useState(null)

  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])
  const timerRef = useRef(null)

  // Format time as MM:SS
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  // Start timer
  const startTimer = () => {
    timerRef.current = setInterval(() => {
      setRecordingTime(prev => prev + 1)
    }, 1000)
  }

  // Stop timer
  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  // Initialize camera
  const initializeCamera = async () => {
    try {
      const constraints = {
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          facingMode: 'environment' // Use back camera on mobile
        },
        audio: true
      }

      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      streamRef.current = stream
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.play()
      }
      
      setHasPermission(true)
    } catch (error) {
      console.error('Error accessing camera:', error)
      setHasPermission(false)
    }
  }

  // Start recording
  const startRecording = useCallback(async () => {
    console.log('=== START RECORDING DEBUG ===')
    console.log('Current stream:', streamRef.current)
    console.log('Has permission:', hasPermission)
    console.log('Is recording:', isRecording)
    console.log('Is starting recording:', isStartingRecording)
    
    // Prevent double-taps and multiple simultaneous recording attempts
    if (isRecording || isStartingRecording) {
      console.log('Already recording or starting recording, ignoring...')
      return
    }

    setIsStartingRecording(true)
    
    if (!streamRef.current) {
      console.log('No stream, initializing camera...')
      await initializeCamera()
    }

    if (!streamRef.current) {
      console.error('Still no stream after initialization')
      setIsStartingRecording(false)
      return
    }

    try {
      chunksRef.current = []
      const mediaRecorder = new MediaRecorder(streamRef.current, {
        mimeType: 'video/webm;codecs=vp9' // High quality codec
      })

      mediaRecorderRef.current = mediaRecorder

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' })
        setRecordedBlob(blob)
        setIsPreview(true)
        stopTimer()
      }

      mediaRecorder.start()
      console.log('MediaRecorder started, setting isRecording to true')
      setIsRecording(true)
      setIsStartingRecording(false)
      setRecordingTime(0)
      startTimer()
      console.log('Recording started successfully')
    } catch (error) {
      console.error('Error starting recording:', error)
      setIsStartingRecording(false)
    }
  }, [isRecording, isStartingRecording, hasPermission])

  // Stop recording
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
      setIsPaused(false)
    }
  }, [isRecording])

  // Pause/Resume recording
  const togglePause = useCallback(() => {
    if (!mediaRecorderRef.current) return

    if (isPaused) {
      mediaRecorderRef.current.resume()
      startTimer()
      setIsPaused(false)
    } else {
      mediaRecorderRef.current.pause()
      stopTimer()
      setIsPaused(true)
    }
  }, [isPaused])

  // Reset recording
  const resetRecording = () => {
    setIsRecording(false)
    setIsPaused(false)
    setRecordedBlob(null)
    setRecordingTime(0)
    setIsPreview(false)
    chunksRef.current = []
    stopTimer()
    
    // Restart camera preview
    if (streamRef.current && videoRef.current) {
      videoRef.current.srcObject = streamRef.current
      videoRef.current.play()
    }
  }

  // Use recorded video
  const useRecording = () => {
    if (recordedBlob) {
      // Convert WebM to MP4-compatible file
      const file = new File([recordedBlob], `recorded-video-${Date.now()}.webm`, {
        type: 'video/webm'
      })
      onRecordingComplete(file)
    }
  }

  // Download recorded video
  const downloadRecording = () => {
    if (recordedBlob) {
      const url = URL.createObjectURL(recordedBlob)
      const a = document.createElement('a')
      a.href = url
      a.download = `recorded-video-${Date.now()}.webm`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    }
  }

  // Close recorder
  const closeRecorder = () => {
    // Stop all tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
    }
    stopTimer()
    onRecordingCancel()
  }

  // Create portal container on mount
  useEffect(() => {
    const container = document.createElement('div')
    container.id = 'video-recorder-portal'
    container.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      z-index: 10000;
      pointer-events: none;
    `
    document.body.appendChild(container)
    setPortalContainer(container)
    
    return () => {
      if (document.body.contains(container)) {
        document.body.removeChild(container)
      }
    }
  }, [])

  // Initialize camera on mount
  useEffect(() => {
    if (portalContainer) {
      initializeCamera()
    }
    
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop())
      }
      stopTimer()
    }
  }, [portalContainer])

  // Don't render anything until portal container is ready
  if (!portalContainer) {
    return null
  }

  const recorderContent = (
    <div className="recorder-container">
      {hasPermission === false ? (
        <div className="recorder-error">
          <Camera className="error-icon" />
          <h3>Camera Access Required</h3>
          <p>Please allow camera access to record videos for Gaussian splatting.</p>
          <button className="btn primary" onClick={initializeCamera}>
            Try Again
          </button>
          <button className="btn secondary" onClick={closeRecorder}>
            Cancel
          </button>
        </div>
      ) : (
        <>
          <div className="recorder-header">
            <h2>
              <Camera className="icon" />
              Record Video for Gaussian Splatting
            </h2>
            <button className="close-btn" onClick={closeRecorder}>×</button>
          </div>

      <div className="recorder-content">
        <div className="video-container">
          <video
            ref={videoRef}
            className="recorder-video"
            autoPlay
            muted
            playsInline
          />
          
          {(isRecording || isPaused) && (
            <div className="recording-indicator">
              <div className={`rec-dot ${isPaused ? 'paused' : ''}`}></div>
              <span className="rec-text">
                {isPaused ? 'PAUSED' : 'REC'} {formatTime(recordingTime)}
              </span>
            </div>
          )}
        </div>

        {!isPreview ? (
          <div className="recording-controls">
            {!isRecording ? (
              <button 
                className="btn record-btn"
                onClick={startRecording}
                disabled={!hasPermission || isStartingRecording}
              >
                {isStartingRecording ? (
                  <>
                    <div className="loading-spinner"></div>
                    Starting...
                  </>
                ) : (
                  <>
                    <div className="record-icon"></div>
                    Start Recording
                  </>
                )}
              </button>
            ) : (
              <div className="recording-actions">
                <div className="recording-status">
                  <div className="rec-indicator">
                    <div className={`rec-dot ${isPaused ? 'paused' : ''}`}></div>
                    <span className="rec-text">
                      {isPaused ? 'PAUSED' : 'RECORDING'} {formatTime(recordingTime)}
                    </span>
                  </div>
                </div>
                
                <button 
                  className="btn pause-btn"
                  onClick={togglePause}
                >
                  {isPaused ? <Play className="icon" /> : <Pause className="icon" />}
                  {isPaused ? 'Resume' : 'Pause'}
                </button>
                
                <button 
                  className="btn stop-btn"
                  onClick={stopRecording}
                >
                  <Square className="icon" />
                  Stop Recording
                </button>
              </div>
            )}
            
            <div className="recording-tips">
              <h4>📹 Recording Tips for Best Results:</h4>
              <ul>
                <li>Move camera smoothly around your subject</li>
                <li>Keep good lighting throughout</li>
                <li>Record for 1-3 minutes</li>
                <li>Avoid shaky or fast movements</li>
                <li>Include textured surfaces (avoid mirrors/glass)</li>
              </ul>
            </div>
          </div>
        ) : (
          <div className="preview-controls">
            <h3>Recording Complete!</h3>
            <p>Duration: {formatTime(recordingTime)} | Size: {(recordedBlob?.size / 1024 / 1024).toFixed(2)} MB</p>
            
            <div className="preview-actions">
              <button className="btn primary" onClick={useRecording}>
                <Camera className="icon" />
                Use for Gaussian Splatting
              </button>
              
              <button className="btn secondary" onClick={downloadRecording}>
                <Download className="icon" />
                Download Video
              </button>
              
              <button className="btn secondary" onClick={resetRecording}>
                <RotateCcw className="icon" />
                Record Again
              </button>
            </div>
          </div>
        )}
        </div>
        </>
      )}
    </div>
  )

  return createPortal(recorderContent, portalContainer)
}

export default VideoRecorder
