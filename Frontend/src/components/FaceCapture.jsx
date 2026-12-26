import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, RefreshCw, Upload, XCircle } from 'lucide-react';

export function FaceCapture({ file, onFileChange, disabled = false }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const previewUrlRef = useRef('');

  const applyFile = (nextFile) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
    }
    if (nextFile) {
      const nextUrl = URL.createObjectURL(nextFile);
      previewUrlRef.current = nextUrl;
      setPreviewUrl(nextUrl);
    } else {
      setPreviewUrl('');
    }
    onFileChange(nextFile);
  };

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => stopCamera, []);

  const startCamera = async () => {
    setCameraError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera is not available in this browser. Please upload a clear selfie photo instead.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setCameraError('Camera permission denied or no camera found. You can upload a photo directly.');
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const captured = new File([blob], `face-${Date.now()}.jpg`, { type: 'image/jpeg' });
        applyFile(captured);
        stopCamera();
      },
      'image/jpeg',
      0.92
    );
  };

  const handleUpload = (e) => {
    const chosen = e.target.files?.[0];
    if (!chosen) return;
    stopCamera();
    applyFile(chosen);
  };

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border-2 border-dashed border-rose-200 bg-rose-50/40 p-4">
        {cameraActive ? (
          <div className="space-y-3">
            <div className="relative mx-auto aspect-4/3 max-w-sm overflow-hidden rounded-xl bg-slate-900">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full -scale-x-100 object-cover"
              />
              <div className="pointer-events-none absolute inset-6 rounded-full border-2 border-rose-400/80" />
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={capturePhoto}
                disabled={disabled}
                className="inline-flex items-center gap-2 rounded-xl bg-[#ffb7c5] px-4 py-2 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-[#ffa0b3]"
              >
                <Camera className="h-4 w-4" />
                Capture Selfie
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : previewUrl ? (
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <img
              src={previewUrl}
              alt="Face verification preview"
              className="h-28 w-28 rounded-2xl object-cover shadow-sm ring-2 ring-rose-200"
            />
            <div className="flex-1 space-y-2 text-center sm:text-left">
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Photo ready for female face verification
              </div>
              <p className="text-xs text-slate-500">
                {file?.name} • {((file?.size || 0) / 1024).toFixed(0)} KB
              </p>
              <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                <button
                  type="button"
                  onClick={startCamera}
                  disabled={disabled}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retake
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={disabled}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Choose Another
                </button>
                <button
                  type="button"
                  onClick={() => applyFile(null)}
                  disabled={disabled}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-100"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
              <Camera className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">Live Face Authentication</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Upload a clear, single-person, front-facing photo (JPG, PNG, WEBP • max 5 MB).
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={startCamera}
                disabled={disabled}
                className="inline-flex items-center gap-2 rounded-xl bg-[#ffb7c5] px-4 py-2 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-[#ffa0b3] disabled:opacity-60"
              >
                <Camera className="h-4 w-4" />
                Open Camera
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={disabled}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                Upload Photo
              </button>
            </div>
          </div>
        )}
      </div>

      {cameraError && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
          {cameraError}
        </p>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleUpload}
        className="hidden"
      />
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
