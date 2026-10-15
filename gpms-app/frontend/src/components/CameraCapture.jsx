import { useState, useRef } from 'react'
import { Camera, RefreshCw, Upload, X, Check, Image as ImageIcon } from 'lucide-react'

export function CameraCapture({ value, onChange, label = 'Capture Photo', required = false }) {
  const [streamActive, setStreamActive] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const fileInputRef = useRef(null)

  const startCamera = async () => {
    setCameraError('')
    try {
      // First try standard user / webcam constraint which works on both laptops and phones
      let stream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
      } catch {
        // Fallback to basic video constraint
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      }

      streamRef.current = stream
      setStreamActive(true)
    } catch (err) {
      console.warn('Camera access failed, falling back to file picker', err)
      setCameraError('Camera access failed or is blocked by browser/hardware. Please upload an image or check camera permissions.')
    }
  }

  // Ensure stream is assigned to video element whenever streamActive is true and element is mounted
  const setVideoNode = (node) => {
    videoRef.current = node
    if (node && streamRef.current) {
      node.srcObject = streamRef.current
      node.play().catch((e) => console.warn('Video play error:', e))
    }
  }

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setStreamActive(false)
  }

  const captureFrame = () => {
    if (!videoRef.current) return
    const video = videoRef.current
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera is still initializing, please wait a moment and try again.')
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth || 640
    canvas.height = video.videoHeight || 480
    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
    onChange(dataUrl)
    stopCamera()
  }

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      onChange(reader.result)
    }
    reader.readAsDataURL(file)
  }

  const clearPhoto = () => {
    stopCamera()
    onChange('')
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-medium text-slate-700">
        <span>
          {label} {required && <span className="text-rose-500">*</span>}
        </span>
        {value && (
          <button
            type="button"
            onClick={clearPhoto}
            className="flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700 font-medium"
          >
            <X size={14} /> Remove Photo
          </button>
        )}
      </div>

      {value ? (
        <div className="relative group overflow-hidden rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center">
          <img src={value} alt="Captured preview" className="max-h-56 w-auto object-contain rounded-lg shadow-sm" />
          <div className="absolute top-2 right-2 flex gap-1">
            <button
              type="button"
              onClick={startCamera}
              title="Retake photo"
              className="rounded-full bg-slate-900/70 p-1.5 text-white shadow hover:bg-slate-900 transition"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>
      ) : streamActive ? (
        <div className="relative overflow-hidden rounded-xl border border-slate-300 bg-black">
          <video ref={setVideoNode} autoPlay playsInline muted className="w-full h-56 object-cover" />
          <div className="absolute bottom-3 inset-x-0 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={captureFrame}
              className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-lg hover:bg-emerald-700 transition active:scale-95"
            >
              <Check size={16} /> Snap Photo
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="rounded-full bg-slate-800/80 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 transition"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-4 text-center transition hover:border-brand-400">
          <div className="flex flex-col items-center justify-center gap-2">
            <div className="rounded-full bg-brand-50 p-2.5 text-brand-600">
              <Camera size={22} />
            </div>
            <div className="text-xs font-medium text-slate-700">Capture from Camera or Upload</div>
            <div className="text-[11px] text-slate-400">Security & audit verification snapshot</div>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-brand-700 transition"
              >
                <Camera size={14} /> Open Camera
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 transition"
              >
                <Upload size={14} /> Upload Image
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleFileUpload}
              />
            </div>
          </div>
          {cameraError && <p className="mt-2 text-xs text-rose-500 font-medium">{cameraError}</p>}
        </div>
      )}
    </div>
  )
}

export function ImagePreviewModal({ src, title = 'Photo Verification', onClose }) {
  if (!src) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={onClose}>
      <div className="relative max-h-[90vh] max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100">
            <X size={18} />
          </button>
        </div>
        <div className="flex items-center justify-center bg-slate-900 p-4">
          <img src={src} alt="Verified photo" className="max-h-[75vh] w-auto object-contain rounded-lg shadow" />
        </div>
      </div>
    </div>
  )
}
