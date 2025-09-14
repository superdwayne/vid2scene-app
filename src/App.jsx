import React, { useState, useEffect } from 'react'
import Header from './components/Header'
import UploadSection from './components/UploadSection'
import ProgressSection from './components/ProgressSection'
import SplatBrowser from './components/SplatBrowser'
import LogSection from './components/LogSection'
import SplatViewer from './components/SplatViewer'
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

  return (
    <div className="app">
      <Header />
      <div className="container">
        <div className="main-content">
          <UploadSection
            apiKey={apiKey}
            setApiKey={setApiKey}
            selectedFile={selectedFile}
            setSelectedFile={setSelectedFile}
            isUploading={isUploading}
            setIsUploading={setIsUploading}
            setCurrentJob={setCurrentJob}
            setJobStatus={setJobStatus}
            addLog={addLog}
            error={error}
            setError={setError}
            success={success}
            setSuccess={setSuccess}
            clearMessages={clearMessages}
          />
          <ProgressSection
            currentJob={currentJob}
            jobStatus={jobStatus}
            setJobStatus={setJobStatus}
            apiKey={apiKey}
            addLog={addLog}
            setError={setError}
            setSuccess={setSuccess}
          />
        </div>

        {/* Splat Browser - shows your completed jobs */}
        <SplatBrowser
          apiKey={apiKey}
          onSelectJob={handleSelectJob}
          addLog={addLog}
        />

        {/* Manual Job ID Entry Section */}
        {apiKey && (
          <div className="card test-viewer-section">
            <h2>🔍 Manual Job Lookup</h2>
            <p>Enter a specific job ID to view its 3D Gaussian splat:</p>
            <div className="test-controls">
              <input
                type="text"
                className="test-job-input"
                placeholder="Enter Job ID (e.g., dbe28bf7-81ca-4195-afc9-ac34d8c936c8)"
                value={testJobId}
                onChange={(e) => setTestJobId(e.target.value)}
              />
              <button 
                className="btn viewer-btn"
                onClick={openTestViewer}
                disabled={!testJobId || !apiKey}
              >
                View 3D Splat
              </button>
            </div>
          </div>
        )}

        <LogSection logs={logs} />
      </div>

      {showSplatViewer && selectedJobId && apiKey && (
        <SplatViewer 
          jobId={selectedJobId}
          apiKey={apiKey}
          onClose={closeSplatViewer}
        />
      )}
    </div>
  )
}

export default App