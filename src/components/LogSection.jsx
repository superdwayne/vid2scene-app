import React from 'react'
import { Terminal } from 'lucide-react'

const LogSection = ({ logs }) => {
  if (logs.length === 0) return null

  return (
    <div className="log-section">
      <h3>
        <Terminal className="icon" />
        Activity Log
      </h3>
      <div className="log-container">
        {logs.map((log, index) => (
          <div key={index} className="log-entry">
            {log}
          </div>
        ))}
      </div>
    </div>
  )
}

export default LogSection
