import React, { useState } from 'react'
import UploadSection from './UploadSection'
import ProgressSection from './ProgressSection'
import SplatBrowser from './SplatBrowser'
import LogSection from './LogSection'
import SplatViewer from './SplatViewer'
import { ArrowLeft } from 'lucide-react'

const AdminPage = ({
  apiKey,
  setApiKey,
  selectedFile,
  setSelectedFile,
  isUploading,
  setIsUploading,
  currentJob,
  setCurrentJob,
  jobStatus,
  setJobStatus,
  logs,
  addLog,
  error,
  setError,
  success,
  setSuccess,
  clearMessages,
  selectedJobId,
  setSelectedJobId,
  showSplatViewer,
  setShowSplatViewer,
  testJobId,
  setTestJobId,
  onBackToCamera
}) => {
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
    <div className="admin-page">
      <div className="admin-header">
        <button className="back-btn" onClick={onBackToCamera}>
          <ArrowLeft size={20} />
          Back to Camera
        </button>
        <h1>Vid2Scene Admin</h1>
      </div>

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

export default AdminPage
