import { useEffect, useRef, useState } from 'react';
import { Eye, ExternalLink, FileText, Loader2 } from 'lucide-react';
import { fetchProtectedFileBlob, getLocalFileUrl } from '../lib/api.js';
import { Modal } from './Modal.jsx';

export function AuthFileButton({ path, label = 'View Document', className = '' }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [objectUrl, setObjectUrl] = useState('');
  const [textContent, setTextContent] = useState('');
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
    setTextContent('');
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

      const looksLikeText =
        (mime && mime.startsWith('text/')) || path.toLowerCase().endsWith('.txt');
      if (looksLikeText) {
        const text = await blob.text();
        setTextContent(text);
      }
    } catch (err) {
      setError(err.message || 'Could not load document.');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setOpen(false);
    setTextContent('');
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = '';
      setObjectUrl('');
    }
  };

  if (!path) {
    return <span className="text-xs text-slate-400">Not uploaded</span>;
  }

  const localUrl = getLocalFileUrl(path);
  const isPdf = contentType.includes('pdf') || path.toLowerCase().endsWith('.pdf');
  const isText = contentType.startsWith('text/') || path.toLowerCase().endsWith('.txt');

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={`inline-flex items-center gap-1.5 rounded-sm bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-[#fff0f3] hover:text-slate-900 ${className}`}
      >
        <Eye className="h-3.5 w-3.5" />
        {label}
      </button>

      <Modal open={open} onClose={handleClose} title={label} subtitle={localUrl || path} size="lg">
        {localUrl ? (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <a
              href={localUrl}
              target="_blank"
              rel="noreferrer"
              className="truncate font-mono text-slate-600 underline decoration-slate-300 hover:text-slate-900"
            >
              {localUrl}
            </a>
            <a
              href={objectUrl || localUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-[#ffb7c5] px-2.5 py-1 font-medium text-slate-900 transition hover:bg-[#ffa0b3]"
            >
              Open in New Tab
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        ) : null}

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-[#ffb7c5]" />
            Loading local document...
          </div>
        ) : error ? (
          <div className="rounded-sm bg-rose-50 p-4 text-sm text-rose-700 ring-1 ring-rose-200">
            {error}
          </div>
        ) : objectUrl ? (
          <div className="space-y-4">
            {isPdf ? (
              <div className="space-y-3">
                <iframe
                  src={objectUrl}
                  title={label}
                  className="h-[60vh] w-full rounded-sm border border-slate-200 bg-white"
                />
                <div className="flex items-center justify-between rounded-sm bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <FileText className="h-4 w-4 text-rose-600" />
                    PDF Document
                  </span>
                  <a
                    href={objectUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-slate-900 hover:underline"
                  >
                    Open Full PDF
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            ) : isText ? (
              <pre className="max-h-[60vh] overflow-auto rounded-sm border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                {textContent || '(Empty text document)'}
              </pre>
            ) : (
              <img
                src={objectUrl}
                alt={label}
                className="mx-auto max-h-[65vh] rounded-sm object-contain ring-1 ring-slate-200"
              />
            )}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
