import { useEffect, useRef, useState } from 'react';
import { Eye, ExternalLink, FileText, Loader2 } from 'lucide-react';
import { fetchProtectedFileBlob } from '../lib/api.js';
import { Modal } from './Modal.jsx';

export function AuthFileButton({ path, label = 'View Document', className = '' }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [objectUrl, setObjectUrl] = useState('');
  const [contentType, setContentType] = useState('');
  const urlRef = useRef('');

  useEffect(() => {
    return () => {
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
      }
    };
  }, []);

  const handleOpen = async () => {
    setOpen(true);
    setLoading(true);
    setError('');
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = '';
      setObjectUrl('');
    }
    try {
      const { blob, contentType: mime } = await fetchProtectedFileBlob(path);
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setObjectUrl(url);
      setContentType(mime || '');
    } catch (err) {
      setError(err.message || 'Could not load document.');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setOpen(false);
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = '';
      setObjectUrl('');
    }
  };

  if (!path) {
    return <span className="text-xs text-slate-400">Not uploaded</span>;
  }

  const isPdf = contentType.includes('pdf') || path.toLowerCase().endsWith('.pdf');

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={`inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-rose-50 hover:text-rose-700 ${className}`}
      >
        <Eye className="h-3.5 w-3.5" />
        {label}
      </button>

      <Modal open={open} onClose={handleClose} title={label} subtitle={path} size="lg">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-rose-600" />
            Loading protected document...
          </div>
        ) : error ? (
          <div className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700 ring-1 ring-rose-200">
            {error}
          </div>
        ) : objectUrl ? (
          <div className="space-y-4">
            {isPdf ? (
              <div className="flex flex-col items-center gap-3 rounded-xl bg-slate-50 p-6 ring-1 ring-slate-200">
                <FileText className="h-10 w-10 text-rose-600" />
                <p className="text-sm font-medium text-slate-700">PDF Document Ready</p>
                <a
                  href={objectUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffb7c5] px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-[#ffa0b3]"
                >
                  Open PDF in New Tab
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            ) : (
              <img
                src={objectUrl}
                alt={label}
                className="mx-auto max-h-[65vh] rounded-xl object-contain ring-1 ring-slate-200"
              />
            )}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
