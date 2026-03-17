import React from 'react'
import { X, Info } from 'lucide-react'

const InfoModal = ({ isOpen, onClose }) => {
  if (!isOpen) return null

  return (
    <div className="modal-overlay-fullscreen" onClick={onClose}>
      <div className="modal-container-fullscreen" onClick={(e) => e.stopPropagation()}>
        <button className="close-btn-fullscreen" onClick={onClose}>
          <X size={24} />
        </button>
        
        <div className="modal-content-fullscreen">
          <img 
            src="/info.png" 
            alt="Street Art Preservation Project Information" 
            className="info-image-fullscreen"
          />
          <div className="info-text-overlay">
            <div className="info-text-content">
              <p className="info-main-text">
                In NDSM, the street art changes daily. This project aims to preserve the art through Gaussian Splatting.
              </p>
              <p className="info-instruction-text">
                Simply scan the wall before you paint over it, and scan once more once your art is complete.
              </p>
              <p className="info-honor-text">
                That way, we can honour and pay respect to the incredible street artists.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default InfoModal
