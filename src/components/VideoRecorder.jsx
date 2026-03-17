import React, { useState, useRef, useCallback, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Camera, Square, Play, Pause, RotateCcw, Download } from 'lucide-react'

const VideoRecorder = ({ onRecordingComplete, onRecordingCancel }) => {
  const [isRecording, setIsRecording] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [recordingTime, setRecordingTime] = useState(0)
  const [hasPermission, setHasPermission] = useState(null)
  const [isStartingRecording, setIsStartingRecording] = useState(false)
  const [portalContainer, setPortalContainer] = useState(null)
  
  // Use refs to track current state for callbacks
  const isRecordingRef = useRef(false)
  const isStartingRecordingRef = useRef(false)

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
    console.log('Is recording:', isRecordingRef.current)
    console.log('Is starting recording:', isStartingRecordingRef.current)
    
    // Prevent double-taps and multiple simultaneous recording attempts
    if (isRecordingRef.current || isStartingRecordingRef.current) {
      console.log('Already recording or starting recording, ignoring...')
      return
    }

    setIsStartingRecording(true)
    isStartingRecordingRef.current = true
    
    if (!streamRef.current) {
      console.log('No stream, initializing camera...')
      await initializeCamera()
    }

    if (!streamRef.current) {
      console.error('Still no stream after initialization')
      setIsStartingRecording(false)
      isStartingRecordingRef.current = false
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
        stopTimer()
        
        // Create a better filename with timestamp
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
        const file = new File([blob], `vid2scene-capture-${timestamp}.webm`, {
          type: 'video/webm'
        })
        
        // Go directly back to camera page with the recorded file
        onRecordingComplete(file)
      }

      mediaRecorder.start()
      console.log('MediaRecorder started, setting isRecording to true')
      setIsRecording(true)
      isRecordingRef.current = true
      setIsStartingRecording(false)
      isStartingRecordingRef.current = false
      setRecordingTime(0)
      startTimer()
      console.log('Recording started successfully')
    } catch (error) {
      console.error('Error starting recording:', error)
      setIsStartingRecording(false)
      isStartingRecordingRef.current = false
    }
  }, [hasPermission])

  // Stop recording
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecordingRef.current) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
      isRecordingRef.current = false
      setIsPaused(false)
    }
  }, [])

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
          <button className="close-btn-recorder" onClick={closeRecorder}>×</button>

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

        <div className="recording-controls">
          {!isRecording ? (
            <button 
              className="btn record-btn-simple"
              onClick={startRecording}
              disabled={!hasPermission || isStartingRecording}
            >
              {isStartingRecording ? (
                <div className="loading-spinner"></div>
              ) : (
                <div className="record-icon"></div>
              )}
            </button>
          ) : (
            <div className="recording-actions">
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
        </div>
        </div>
        </>
      )}
    </div>
  )

  return createPortal(recorderContent, portalContainer)
}

export default VideoRecorder
