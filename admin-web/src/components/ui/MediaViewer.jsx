import { X, ZoomIn } from 'lucide-react'
import { useState } from 'react'
import { getImageUrl } from '../../lib/utils'

/**
 * Check if file is a video based on extension
 */
function isVideoFile(file) {
  if (!file) return false
  const videoExtensions = ['.mp4', '.mov', '.avi', '.webm', '.mkv', '.m4v']
  const lowerFile = file.toLowerCase()
  return videoExtensions.some(ext => lowerFile.includes(ext))
}

/**
 * MediaViewer - Component to display images and videos with fullscreen modal
 * @param {string} file - File path or URL
 * @param {string} alt - Alt text for image
 * @param {string} className - Additional CSS classes for the container
 * @param {string} mediaClassName - Additional CSS classes for the media element
 */
export default function MediaViewer({ 
  file, 
  alt = 'Media', 
  className = '',
  mediaClassName = 'max-h-64 rounded-lg object-cover border cursor-pointer'
}) {
  const [isModalOpen, setIsModalOpen] = useState(false)

  if (!file) return null

  const mediaUrl = getImageUrl(file)
  const isVideo = isVideoFile(file)

  const openModal = () => setIsModalOpen(true)
  const closeModal = () => setIsModalOpen(false)

  return (
    <>
      {/* Thumbnail/Preview */}
      <div className={`relative group ${className}`}>
        {isVideo ? (
          <div className="relative">
            <video
              src={mediaUrl}
              className={mediaClassName}
              muted
              playsInline
              preload="metadata"
              onClick={openModal}
            />
            {/* Play overlay */}
            <div 
              className="absolute inset-0 flex items-center justify-center bg-black/30 rounded-lg cursor-pointer hover:bg-black/40 transition-colors"
              onClick={openModal}
            >
              <div className="w-12 h-12 rounded-full bg-white/90 flex items-center justify-center">
                <svg className="w-6 h-6 text-gray-800 ml-1" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative">
            <img
              src={mediaUrl}
              alt={alt}
              className={mediaClassName}
              onClick={openModal}
            />
            {/* Zoom overlay on hover */}
            <div 
              className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/20 rounded-lg cursor-pointer transition-colors"
              onClick={openModal}
            >
              <ZoomIn className="w-8 h-8 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Modal */}
      {isModalOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90"
          onClick={closeModal}
        >
          {/* Close button */}
          <button
            className="absolute top-4 right-4 p-2 rounded-full bg-white/20 hover:bg-white/30 transition-colors z-10"
            onClick={closeModal}
          >
            <X className="w-6 h-6 text-white" />
          </button>

          {/* Media content */}
          <div 
            className="max-w-[90vw] max-h-[90vh] flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {isVideo ? (
              <video
                src={mediaUrl}
                className="max-w-full max-h-[90vh] rounded-lg"
                controls
                autoPlay
                playsInline
              />
            ) : (
              <img
                src={mediaUrl}
                alt={alt}
                className="max-w-full max-h-[90vh] object-contain rounded-lg"
              />
            )}
          </div>

          {/* Hint text */}
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white/60 text-sm">
            Click bên ngoài hoặc nút X để đóng
          </p>
        </div>
      )}
    </>
  )
}

/**
 * MediaPreview - Simpler component just for preview without modal
 */
export function MediaPreview({ file, alt = 'Media', className = '' }) {
  if (!file) return null

  const mediaUrl = getImageUrl(file)
  const isVideo = isVideoFile(file)

  if (isVideo) {
    return (
      <video
        src={mediaUrl}
        className={className || 'max-h-40 rounded-lg object-cover'}
        muted
        playsInline
        preload="metadata"
      />
    )
  }

  return (
    <img
      src={mediaUrl}
      alt={alt}
      className={className || 'max-h-40 rounded-lg object-cover'}
    />
  )
}
