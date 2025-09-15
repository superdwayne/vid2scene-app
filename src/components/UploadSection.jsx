import React, { useRef, useState } from 'react'
import { Upload, Video, Loader2, Camera } from 'lucide-react'
import { vid2sceneAPI } from '../services/api'
import VideoRecorder from './VideoRecorder'

const UploadSection = ({
  apiKey,
  setApiKey,
  selectedFile,
  setSelectedFile,
  isUploading,
  setIsUploading,
  setCurrentJob,
  setJobStatus,
  addLog,
  error,
  setError,
  success,
  setSuccess,
  clearMessages
}) => {
  const fileInputRef = useRef(null)
  const [showRecorder, setShowRecorder] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)

  const handleFileSelect = (file) => {
    console.log('=== FILE SELECTION DEBUG ===')
    console.log('Selected file:', file)
    console.log('File type:', file?.type)
    console.log('File size:', file?.size)
    console.log('File name:', file?.name)
    
    if (file && file.type.startsWith('video/')) {
      setSelectedFile(file)
      clearMessages()
      addLog(`Selected file: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)`)
      console.log('File selected successfully')
    } else {
      console.error('Invalid file type:', file?.type)
      setError(`Please select a valid video file. Selected file type: ${file?.type || 'unknown'}`)
    }
  }

  const handleFileDrop = (e) => {
    e.preventDefault()
    e.currentTarget.classList.remove('dragover')
    const file = e.dataTransfer.files[0]
    handleFileSelect(file)
  }

  const handleFileChange = (e) => {
    const file = e.target.files[0]
    handleFileSelect(file)
  }

  const handleRecordingComplete = (recordedFile) => {
    handleFileSelect(recordedFile)
    setShowRecorder(false)
    addLog(`Recorded new video: ${recordedFile.name}`)
  }

  const handleRecordingCancel = () => {
    setShowRecorder(false)
  }

  const startRecording = () => {
    setShowRecorder(true)
  }

  const startProcessing = async () => {
    console.log('=== UPLOAD DEBUG ===')
    console.log('API Key:', apiKey ? `${apiKey.substring(0, 8)}...` : 'None')
    console.log('Selected File:', selectedFile)
    
    if (!apiKey || !selectedFile) {
      const missingItems = []
      if (!apiKey) missingItems.push('API key')
      if (!selectedFile) missingItems.push('video file')
      setError(`Please provide: ${missingItems.join(', ')}`)
      return
    }

    setIsUploading(true)
    setError('')
    clearMessages()
    addLog('Starting upload process...')

    try {
      // Initialize API with key
      console.log('Setting API key...')
      vid2sceneAPI.setApiKey(apiKey)

      // Step 1: Generate upload URL
      const fileExtension = selectedFile.name.split('.').pop()
      console.log(`File extension: ${fileExtension}`)
      addLog(`Generating upload URL for .${fileExtension} file...`)
      
      console.log('Calling generateUploadUrl...')
      const uploadData = await vid2sceneAPI.generateUploadUrl(fileExtension)
      console.log('Upload data received:', uploadData)
      
      // Step 2: Upload file with progress tracking
      addLog('Uploading file to cloud storage...')
      console.log('Starting file upload to:', uploadData.url)
      
      const progressCallback = (progress) => {
        setUploadProgress(progress)
        if (progress < 100) {
          addLog(`Upload progress: ${progress}%`)
        }
      }
      
      await vid2sceneAPI.uploadFile(uploadData.url, selectedFile, progressCallback)
      console.log('File upload completed')
      addLog('File uploaded successfully')
      setUploadProgress(100)

      // Step 3: Create processing job
      addLog('Creating processing job...')
      console.log('Creating job with blob_name:', uploadData.blob_name)
      const jobData = await vid2sceneAPI.createJob(uploadData.blob_name, selectedFile.name)
      console.log('Job created:', jobData)
      
      setCurrentJob(jobData)
      setJobStatus(jobData)
      addLog(`Job created with ID: ${jobData.job_id}`)
      setSuccess('Job created successfully! Processing will begin shortly.')

    } catch (err) {
      console.error('Upload process failed:', err)
      console.error('Error stack:', err.stack)
      setError(`Upload failed: ${err.message}`)
      addLog(`Error: ${err.message}`)
    } finally {
      setIsUploading(false)
      setUploadProgress(0)
    }
  }

  if (showRecorder) {
    return <VideoRecorder 
      onRecordingComplete={handleRecordingComplete}
      onRecordingCancel={handleRecordingCancel}
    />
  }

  return (
    <div className="card upload-section">
      <h2>
        <Video className="icon" />
        Upload & Process
      </h2>
      
      <input
        type="password"
        className="api-key-input"
        placeholder="Enter your Vid2Scene API key"
        value={apiKey}
        onChange={(e) => setApiKey(e.target.value)}
      />

      <div className="upload-options">
        <div 
          className="file-upload"
          onDrop={handleFileDrop}
          onDragOver={(e) => e.preventDefault()}
          onDragEnter={(e) => e.currentTarget.classList.add('dragover')}
          onDragLeave={(e) => e.currentTarget.classList.remove('dragover')}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            className="file-input"
            accept="video/*"
            onChange={handleFileChange}
          />
          <Upload className="upload-icon" />
          <div className="upload-text">
            {selectedFile ? '📹 File selected' : 'Drop video here or click to browse'}
          </div>
          <div className="upload-subtext">
            Supports MP4, MOV, AVI and other video formats
          </div>
        </div>

        <div className="upload-divider">
          <span>OR</span>
        </div>

        <button 
          className="btn record-btn"
          onClick={startRecording}
        >
          <Camera className="icon" />
          Record New Video
        </button>
      </div>

      {selectedFile && (
        <div className="file-info">
          <strong>Selected file:</strong> {selectedFile.name}<br/>
          <strong>Size:</strong> {(selectedFile.size / 1024 / 1024).toFixed(2)} MB<br/>
          <strong>Type:</strong> {selectedFile.type}
        </div>
      )}

      {error && <div className="error-message">{error}</div>}
      {success && <div className="success-message">{success}</div>}

      {isUploading && uploadProgress > 0 && (
        <div className="upload-progress">
          <div className="progress-bar">
            <div 
              className="progress-fill" 
              style={{ width: `${uploadProgress}%` }}
            ></div>
          </div>
          <div className="progress-text">{uploadProgress}% uploaded</div>
        </div>
      )}

      <button 
        className="btn primary"
        onClick={startProcessing}
        disabled={!apiKey || !selectedFile || isUploading}
      >
        {isUploading ? (
          <>
            <Loader2 className="loading-spinner" />
            {uploadProgress > 0 ? `Uploading... ${uploadProgress}%` : 'Uploading...'}
          </>
        ) : (
          <>
            🚀 Start Gaussian Splatting
          </>
        )}
      </button>
    </div>
  )
}

export default UploadSection
