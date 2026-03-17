import React, { useState, useEffect, useRef } from 'react'
import { BarChart3, Download, Image as ImageIcon, Eye } from 'lucide-react'
import { vid2sceneAPI } from '../services/api'
import SplatViewer from './SplatViewer'

const ProgressSection = ({
  currentJob,
  jobStatus,
  setJobStatus,
  apiKey,
  addLog,
  setError,
  setSuccess
}) => {
  const [previewUrl, setPreviewUrl] = useState('')
  const [showSplatViewer, setShowSplatViewer] = useState(false)
  const statusCheckInterval = useRef(null)

  const checkJobStatus = async (jobId) => {
    try {
      vid2sceneAPI.setApiKey(apiKey)
      const status = await vid2sceneAPI.checkJobStatus(jobId)
      setJobStatus(status)

      const statusText = status.percent_complete !== null 
        ? `${status.status} (${status.percent_complete}%)`
        : status.status
      
      addLog(`Status: ${statusText}`)

      if (status.status === 'Finished') {
        addLog('🎉 Processing completed successfully!')
        setSuccess('Gaussian splatting processing completed! You can now view and download the results.')
        getPreviewUrl(jobId)
        
        // Send completion notification
        try {
          const jobData = {
            jobId: jobId,
            fileName: currentJob?.filename || 'Unknown',
            fileSize: currentJob?.file_size || 0,
            uploadTime: currentJob?.created_at || new Date().toISOString(),
            splatUrl: `${window.location.origin}?job=${jobId}`,
            processingTime: status.processing_time || null
          };
          
          await vid2sceneAPI.sendCompletionNotification(jobData, 'completion');
          addLog('📧 Completion notification sent!')
        } catch (notificationError) {
          console.error('Failed to send completion notification:', notificationError);
          addLog('⚠️ Failed to send completion notification')
        }
      } else if (status.status === 'Failed') {
        addLog('❌ Processing failed')
        setError('Processing failed. Please try again with a different video.')
        
        // Send failure notification
        try {
          const jobData = {
            jobId: jobId,
            fileName: currentJob?.filename || 'Unknown',
            fileSize: currentJob?.file_size || 0,
            uploadTime: currentJob?.created_at || new Date().toISOString(),
            processingTime: status.processing_time || null
          };
          
          await vid2sceneAPI.sendCompletionNotification(jobData, 'completion', status.error_message || 'Processing failed');
          addLog('📧 Failure notification sent!')
        } catch (notificationError) {
          console.error('Failed to send failure notification:', notificationError);
          addLog('⚠️ Failed to send failure notification')
        }
      } else {
        addLog('💡 Job still in progress. Click "Refresh" to check status again.')
      }
    } catch (err) {
      addLog(`Error checking status: ${err.message}`)
    }
  }

  const getPreviewUrl = async (jobId) => {
    try {
      const url = await vid2sceneAPI.getPreviewUrl(jobId)
      if (url) {
        setPreviewUrl(url)
        addLog('Preview image loaded')
      }
    } catch (err) {
      console.error('Failed to get preview:', err)
    }
  }

  const downloadFile = async (jobId, fileType) => {
    try {
      await vid2sceneAPI.downloadFile(jobId, fileType)
      addLog(`Downloaded ${fileType.toUpperCase()} file successfully`)
      setSuccess(`${fileType.toUpperCase()} file downloaded successfully!`)
    } catch (err) {
      setError(`Failed to download ${fileType} file: ${err.message}`)
    }
  }

  const openSplatViewer = () => {
    setShowSplatViewer(true)
    addLog('Opening 3D Gaussian splat viewer...')
  }

  const closeSplatViewer = () => {
    setShowSplatViewer(false)
  }

  useEffect(() => {
    if (currentJob && apiKey) {
      // Check status once only - no auto-refresh
      checkJobStatus(currentJob.job_id)
    }

    return () => {
      if (statusCheckInterval.current) {
        clearInterval(statusCheckInterval.current)
      }
    }
  }, [currentJob, apiKey])

  const getStatusBadgeClass = (status) => {
    if (status?.includes('Queued')) return 'status-queued'
    if (status?.includes('Processing') || status?.includes('Generating')) return 'status-processing'
    if (status === 'Finished') return 'status-finished'
    if (status === 'Failed') return 'status-failed'
    return 'status-queued'
  }

  const getProgressPercentage = () => {
    if (!jobStatus) return 0
    if (jobStatus.percent_complete !== null) return jobStatus.percent_complete
    if (jobStatus.status === 'Finished') return 100
    if (jobStatus.status.includes('Processing') || jobStatus.status.includes('Generating')) return 50
    return 10
  }

  return (
    <>
      <div className="card progress-section">
        <h2>
          <BarChart3 className="icon" />
          Progress & Results
        </h2>
        
        {jobStatus ? (
          <>
            <div className="job-info">
              <h3>Job Information</h3>
              <div className="job-detail">
                <span>Job ID:</span>
                <span>{currentJob?.job_id?.slice(0, 8)}...</span>
              </div>
              <div className="job-detail">
                <span>Title:</span>
                <span>{jobStatus.title}</span>
              </div>
              <div className="job-detail">
                <span>Method:</span>
                <span>{jobStatus.reconstruction_method}</span>
              </div>
              <div className="job-detail">
                <span>Status:</span>
                <span className={`status-badge ${getStatusBadgeClass(jobStatus.status)}`}>
                  {jobStatus.status}
                </span>
              </div>
            </div>

            <div className="progress-bar">
              <div 
                className="progress-fill"
                style={{width: `${getProgressPercentage()}%`}}
              ></div>
            </div>
            <div className="progress-text">
              {getProgressPercentage()}% Complete
            </div>

            {jobStatus.status === 'Finished' && (
              <>
                <div className="viewer-section">
                  <h3>🎯 3D Viewer</h3>
                  <button 
                    className="btn viewer-btn"
                    onClick={openSplatViewer}
                  >
                    <Eye className="icon" />
                    View 3D Gaussian Splat
                  </button>
                </div>

                <div className="download-section">
                  <h3>📥 Download Results</h3>
                  <button 
                    className="btn download-btn"
                    onClick={() => downloadFile(currentJob.job_id, 'ply')}
                  >
                    <Download className="icon" />
                    Download PLY File
                  </button>
                  <button 
                    className="btn download-btn"
                    onClick={() => downloadFile(currentJob.job_id, 'spz')}
                  >
                    <Download className="icon" />
                    Download SPZ File
                  </button>
                </div>
              </>
            )}

            {previewUrl && (
              <div className="preview-section">
                <h3>
                  <ImageIcon className="icon" />
                  Preview
                </h3>
                <img 
                  src={previewUrl} 
                  alt="3D Scene Preview" 
                  className="preview-image"
                />
              </div>
            )}
          </>
        ) : (
          <div className="empty-state">
            Upload a video to start processing
          </div>
        )}
      </div>

      {showSplatViewer && currentJob && (
        <SplatViewer 
          jobId={currentJob.job_id}
          apiKey={apiKey}
          onClose={closeSplatViewer}
        />
      )}
    </>
  )
}

export default ProgressSection
