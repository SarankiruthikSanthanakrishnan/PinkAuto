import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, ScanFace } from 'lucide-react';
import { FaceCapture } from '../components/FaceCapture.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { AuthFileButton } from '../components/AuthFilePreview.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtimeEvent } from '../context/RealtimeContext.jsx';
import { apiRequest, formatApiError } from '../lib/api.js';
import { formatDateTime, getRoleHomePath } from '../lib/utils.js';

export function FaceVerifyPage() {
  const { user, latestFaceVerification, refreshMe } = useAuth();
  const [faceFile, setFaceFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useRealtimeEvent('face:updated', () => {
    refreshMe();
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!faceFile) {
      setError('Please capture a selfie or upload a clear photo first.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('faceImage', faceFile);
      const res = await apiRequest('/auth/face-verify', {
        method: 'POST',
        body: formData,
      });
      setSuccess(res.message || 'Face verification photo submitted.');
      setFaceFile(null);
      await refreshMe();
    } catch (err) {
      setError(formatApiError(err));
      await refreshMe();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full px-4 py-8 sm:px-6">
      <Link
        to={getRoleHomePath(user?.userType)}
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-rose-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to dashboard
      </Link>

      <div className="rounded-sm bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-sm bg-rose-50 text-rose-600">
              <ScanFace className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Female Face Verification</h1>
              <p className="text-sm text-slate-500">
                Required before booking or accepting rides on PinkPath.
              </p>
            </div>
          </div>
          <StatusBadge status={user?.faceVerificationStatus} />
        </div>

        {latestFaceVerification && (
          <div className="mt-6 rounded-sm bg-slate-50 p-4 ring-1 ring-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Latest Submission
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Provider: <span className="font-semibold">{latestFaceVerification.provider}</span> •{' '}
                  Submitted {formatDateTime(latestFaceVerification.createdAt)}
                </p>
                {latestFaceVerification.rejectionReason && (
                  <p className="mt-1.5 text-xs font-medium text-rose-700">
                    Reason: {latestFaceVerification.rejectionReason}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={latestFaceVerification.status} />
                <AuthFileButton path={latestFaceVerification.imagePath} label="View Photo" />
              </div>
            </div>
          </div>
        )}

        {success && (
          <div className="mt-5 flex items-start gap-2 rounded-sm bg-emerald-50 p-3 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {error && (
          <div className="mt-5 flex items-start gap-2 rounded-sm bg-rose-50 p-3 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <FaceCapture file={faceFile} onFileChange={setFaceFile} disabled={submitting} />
          <button
            type="submit"
            disabled={submitting || !faceFile}
            className="flex w-full items-center justify-center gap-2 rounded-sm bg-[#ffb7c5] px-5 py-3 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-[#ffa0b3] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? 'Submitting...' : 'Submit New Face Verification Photo'}
          </button>
        </form>
      </div>
    </div>
  );
}
