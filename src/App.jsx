import React, { useState, useEffect } from 'react'
import CameraPage from './components/CameraPage'
import AdminPage from './components/AdminPage'
import { vid2sceneAPI } from './services/api'
import './styles/App.css'

function App() {
  // Initialize API key from environment or empty string
  const [apiKey, setApiKey] = useState(() => {
    const envApiKey = vid2sceneAPI.getApiKey()
    if (envApiKey) {
      console.log('Using API key from environment variables')
    }
    return envApiKey
  })
  const [selectedFile, setSelectedFile] = useState(null)
  const [isUploading, setIsUploading] = useState(false)
  const [currentJob, setCurrentJob] = useState(null)
  const [jobStatus, setJobStatus] = useState(null)
  const [logs, setLogs] = useState([])
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Splat viewer state
  const [selectedJobId, setSelectedJobId] = useState('')
  const [showSplatViewer, setShowSplatViewer] = useState(false)

  // Page routing state
  const [currentPage, setCurrentPage] = useState('camera') // 'camera' or 'admin'

  // Test mode for manual job ID entry
  const [testJobId, setTestJobId] = useState('')

  const addLog = (message) => {
    const timestamp = new Date().toLocaleTimeString()
    setLogs(prev => [...prev, `[${timestamp}] ${message}`])
  }

  const clearMessages = () => {
    setError('')
    setSuccess('')
  }

  const handleSelectJob = (jobId) => {
    setSelectedJobId(jobId)
    setShowSplatViewer(true)
  }

  const closeSplatViewer = () => {
    setShowSplatViewer(false)
    setSelectedJobId('')
  }

  const openTestViewer = () => {
    if (testJobId && apiKey) {
      setSelectedJobId(testJobId)
      setShowSplatViewer(true)
      addLog(`Opening viewer for job: ${testJobId}`)
    }
  }

  const goToAdmin = () => {
    setCurrentPage('admin')
    addLog('Navigated to admin panel')
  }

  const goToCamera = () => {
    setCurrentPage('camera')
    addLog('Navigated back to camera')
  }

  if (currentPage === 'admin') {
    return (
      <AdminPage
        apiKey={apiKey}
        setApiKey={setApiKey}
        selectedFile={selectedFile}
        setSelectedFile={setSelectedFile}
        isUploading={isUploading}
        setIsUploading={setIsUploading}
        currentJob={currentJob}
        setCurrentJob={setCurrentJob}
        jobStatus={jobStatus}
        setJobStatus={setJobStatus}
        logs={logs}
        addLog={addLog}
        error={error}
        setError={setError}
        success={success}
        setSuccess={setSuccess}
        clearMessages={clearMessages}
        selectedJobId={selectedJobId}
        setSelectedJobId={setSelectedJobId}
        showSplatViewer={showSplatViewer}
        setShowSplatViewer={setShowSplatViewer}
        testJobId={testJobId}
        setTestJobId={setTestJobId}
        onBackToCamera={goToCamera}
      />
    )
  }

  return (
    <CameraPage
      selectedFile={selectedFile}
      setSelectedFile={setSelectedFile}
      addLog={addLog}
      onGoToAdmin={goToAdmin}
      apiKey={apiKey}
      isUploading={isUploading}
      setIsUploading={setIsUploading}
      setCurrentJob={setCurrentJob}
      setJobStatus={setJobStatus}
      setError={setError}
      setSuccess={setSuccess}
      clearMessages={clearMessages}
    />
  )
}

export default App