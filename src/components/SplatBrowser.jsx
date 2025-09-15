import React, { useState, useEffect } from 'react'
import { Eye, RefreshCw, Calendar, CheckCircle, XCircle, Loader2, Play } from 'lucide-react'
import { vid2sceneAPI } from '../services/api'

const SplatBrowser = ({ apiKey, onSelectJob, addLog }) => {
  const [jobs, setJobs] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [lastFetch, setLastFetch] = useState(null)

  useEffect(() => {
    if (apiKey) {
      fetchJobs()
    }
  }, [apiKey])

  // Auto-refresh every 30 seconds when there's an API key
  useEffect(() => {
    if (!apiKey) return

    const interval = setInterval(() => {
      console.log('Auto-refreshing jobs...')
      fetchJobs()
    }, 30000) // 30 seconds

    return () => clearInterval(interval)
  }, [apiKey])

  const fetchJobs = async () => {
    if (!apiKey) return

    try {
      setIsLoading(true)
      setError('')
      addLog('Fetching your completed splat jobs...')

      vid2sceneAPI.setApiKey(apiKey)

      // Fetch recent jobs using the API service
      const data = await vid2sceneAPI.getJobs(50, 0) // Get up to 50 recent jobs
      
      console.log('API Response:', data) // Debug log
      console.log('Full response structure:', JSON.stringify(data, null, 2)) // More detailed debug
      
      // Show ALL jobs for now to debug the status issue
      const allJobs = data.results || data || []
      
      // Log each job's status for debugging
      allJobs.forEach((job, index) => {
        console.log(`Job ${index} full object:`, job)
        console.log(`Job ${index}:`, {
          id: job.id || job.job_id,
          status: job.status,
          state: job.state, // Maybe it's called 'state' instead of 'status'
          progress: job.progress,
          title: job.title,
          allKeys: Object.keys(job)
        })
      })
      
      // According to the API docs, the list endpoint only returns job_id and title
      // We need to check individual job status to determine if it's finished
      // For now, let's show all jobs and check their status individually
      const jobsToShow = []
      
      for (const job of allJobs) {
        try {
          const jobId = job.job_id || job.id
          console.log(`Checking detailed status for job: ${jobId}`)
          
          // Get detailed job info to check status
          const jobDetails = await vid2sceneAPI.getJobStatus(jobId)
          console.log(`Job ${jobId} details:`, jobDetails)
          
          if (jobDetails && jobDetails.status === 'Finished') {
            jobsToShow.push({
              ...job,
              ...jobDetails,
              id: jobId
            })
            console.log(`Job ${jobId} is finished, adding to display`)
          } else {
            console.log(`Job ${jobId} status: ${jobDetails?.status || 'unknown'}, not showing`)
          }
        } catch (err) {
          console.error(`Failed to get status for job ${job.job_id || job.id}:`, err)
        }
      }

      console.log('All jobs:', allJobs)
      console.log('Jobs to show:', jobsToShow)

      setJobs(jobsToShow)
      setLastFetch(new Date())
      addLog(`Found ${allJobs.length} total jobs, ${jobsToShow.length} to display`)

    } catch (err) {
      console.error('Failed to fetch jobs:', err)
      setError(`Failed to fetch jobs: ${err.message}`)
      addLog(`Error fetching jobs: ${err.message}`)
    } finally {
      setIsLoading(false)
    }
  }

  const formatDate = (dateString) => {
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    } catch {
      return 'Unknown date'
    }
  }

  const formatJobId = (jobId) => {
    // Show first 8 and last 4 characters of job ID
    if (jobId && jobId.length > 12) {
      return `${jobId.substring(0, 8)}...${jobId.substring(jobId.length - 4)}`
    }
    return jobId
  }

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'finished':
      case 'completed':
        return '#4ade80' // green
      case 'processing':
      case 'running':
        return '#fbbf24' // yellow
      case 'failed':
      case 'error':
        return '#ef4444' // red
      default:
        return '#6b7280' // gray
    }
  }

  const getStatusIcon = (status) => {
    switch (status?.toLowerCase()) {
      case 'finished':
      case 'completed':
        return <CheckCircle className="icon" style={{ color: '#4ade80' }} />
      case 'processing':
      case 'running':
        return <Loader2 className="icon spinning" style={{ color: '#fbbf24' }} />
      case 'failed':
      case 'error':
        return <XCircle className="icon" style={{ color: '#ef4444' }} />
      default:
        return <div className="icon" style={{ color: '#6b7280' }}>?</div>
    }
  }

  const handleViewJob = (job) => {
    const jobId = job.id || job.job_id
    addLog(`Opening 3D viewer for job: ${jobId}`)
    onSelectJob(jobId)
  }

  if (!apiKey) {
    return (
      <div className="card splat-browser">
        <h2>📁 Your Splat Collection</h2>
        <p>Enter your API key above to browse your completed splat jobs.</p>
      </div>
    )
  }

  return (
    <div className="card splat-browser">
      <div className="browser-header">
        <h2>📁 Your Splat Collection</h2>
        <div className="browser-actions">
          <button 
            className="btn icon-btn"
            onClick={fetchJobs}
            disabled={isLoading}
            title="Refresh jobs"
          >
            <RefreshCw className={`icon ${isLoading ? 'spinning' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="error-message" style={{ 
          background: 'rgba(239, 68, 68, 0.1)', 
          border: '1px solid rgba(239, 68, 68, 0.3)',
          borderRadius: '6px',
          padding: '12px',
          marginBottom: '16px',
          color: '#ef4444'
        }}>
          {error}
        </div>
      )}

      {isLoading && (
        <div className="loading-state" style={{ 
          textAlign: 'center', 
          padding: '32px',
          color: '#6b7280'
        }}>
          <Loader2 className="loading-spinner" style={{ marginBottom: '16px' }} />
          <p>Loading your splat jobs...</p>
        </div>
      )}

      {!isLoading && jobs.length === 0 && !error && (
        <div className="empty-state" style={{ 
          textAlign: 'center', 
          padding: '32px',
          color: '#6b7280'
        }}>
          <Eye className="icon" style={{ width: '48px', height: '48px', marginBottom: '16px' }} />
          <p>No completed splat jobs found.</p>
          <small>Upload a video above to create your first 3D scene!</small>
        </div>
      )}

      {!isLoading && jobs.length > 0 && (
        <>
          <div className="jobs-header" style={{ 
            marginBottom: '16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <span style={{ color: '#6b7280', fontSize: '14px' }}>
              {jobs.length} completed job{jobs.length !== 1 ? 's' : ''}
            </span>
            {lastFetch && (
              <span style={{ color: '#6b7280', fontSize: '12px' }}>
                Updated {lastFetch.toLocaleTimeString()}
              </span>
            )}
          </div>

          <div className="jobs-list">
            {jobs.map((job) => {
              const jobId = job.id || job.job_id
              return (
              <div 
                key={jobId} 
                className="job-item"
                style={{
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '8px',
                  padding: '16px',
                  marginBottom: '12px',
                  background: 'rgba(255, 255, 255, 0.02)',
                  transition: 'all 0.2s ease'
                }}
              >
                <div className="job-header" style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: '8px'
                }}>
                  <div className="job-info">
                    <div className="job-title" style={{ 
                      fontWeight: '500',
                      marginBottom: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}>
                      {getStatusIcon(job.status)}
                      <span>{job.name || job.title || `Job ${formatJobId(jobId)}`}</span>
                    </div>
                    <div className="job-meta" style={{ 
                      fontSize: '12px',
                      color: '#9ca3af',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px'
                    }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Calendar className="icon" style={{ width: '12px', height: '12px' }} />
                        {formatDate(job.created_at || job.createdAt)}
                      </span>
                      <span>ID: {formatJobId(jobId)}</span>
                      {job.progress && (
                        <span>Progress: {job.progress}%</span>
                      )}
                    </div>
                  </div>
                  
                  <button
                    className="btn icon-btn"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleViewJob(job)
                    }}
                    style={{ 
                      background: 'rgba(124, 58, 237, 0.2)',
                      border: '1px solid rgba(124, 58, 237, 0.3)',
                      color: '#a855f7'
                    }}
                    title="View 3D Splat"
                  >
                    <Play className="icon" />
                    View
                  </button>
                </div>

                {job.description && (
                  <div className="job-description" style={{ 
                    fontSize: '13px',
                    color: '#d1d5db',
                    marginTop: '8px'
                  }}>
                    {job.description}
                  </div>
                )}
              </div>
            )}
          )}
        </div>
        </>
      )}
    </div>
  )
}

export default SplatBrowser