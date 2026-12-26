import { useState } from 'react';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  Loader2,
  Phone,
  ShieldAlert,
} from 'lucide-react';
import { Modal } from './Modal.jsx';
import { apiRequest, formatApiError } from '../lib/api.js';
import { reverseGeocode } from '../lib/googleMaps.js';

const QUICK_REASONS = [
  'I feel unsafe',
  'Driver went off-route',
  'Vehicle stopped unexpectedly',
  'Need immediate help',
];

const HELPLINES = [
  { label: 'Emergency', number: '112' },
  { label: 'Women Helpline', number: '1091' },
  { label: 'Police', number: '100' },
];

export function SosButton({ rideId = null, floating = false, label = 'SOS' }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('I feel unsafe');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);

  const handleOpen = () => {
    setResult(null);
    setOpen(true);
  };

  const handleSendSos = async () => {
    setSending(true);
    try {
      let coords = {};
      if (navigator.geolocation) {
        await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              const lat = Number(pos.coords.latitude.toFixed(6));
              const lng = Number(pos.coords.longitude.toFixed(6));
              let address = '';
              try {
                address = await reverseGeocode(lat, lng);
              } catch {
                // Keep address empty if geocoding fails
              }
              coords = { lat, lng, ...(address ? { address } : {}) };
              resolve();
            },
            () => resolve(),
            { timeout: 3500 }
          );
        });
      }

      const res = await apiRequest('/sos', {
        method: 'POST',
        body: {
          ...(rideId ? { rideId: Number(rideId) } : {}),
          ...coords,
          message: message.trim() || 'Emergency SOS triggered from PinkPath app.',
        },
      });
      setResult(res);
      toast.success(`SOS Alert #${res.alert?.id} dispatched to PinkPath Safety Team!`);
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {floating ? (
        <button
          type="button"
          onClick={handleOpen}
          aria-label="Emergency SOS"
          className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-1.5 rounded-sm border border-red-700 bg-red-600 px-3.5 py-2 text-xs font-semibold tracking-wide text-white shadow-md transition hover:bg-red-700 active:scale-[0.98] sm:bottom-5 sm:right-5"
        >
          <ShieldAlert className="h-4 w-4" />
          <span>{label}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleOpen}
          className="inline-flex items-center gap-1.5 rounded-sm border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-600 hover:text-white"
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>{label}</span>
        </button>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Emergency SOS"
        subtitle="Send an instant alert with your live GPS location to PinkPath Safety Team."
        size="sm"
      >
        {result ? (
          <div className="space-y-4">
            <div className="rounded-sm border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-900">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="text-sm font-semibold">Alert #{result.alert?.id} dispatched</p>
                  <p className="mt-0.5 text-xs text-emerald-800">{result.message}</p>
                </div>
              </div>
            </div>

            {result.emergencyContact?.phone && (
              <a
                href={`tel:${result.emergencyContact.phone}`}
                className="flex items-center justify-between rounded-sm border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <span>Call {result.emergencyContact.name || 'Emergency Contact'}</span>
                <Phone className="h-3.5 w-3.5 text-rose-600" />
              </a>
            )}

            <div className="grid grid-cols-3 gap-2">
              {HELPLINES.map((h) => (
                <a
                  key={h.number}
                  href={`tel:${h.number}`}
                  className="flex flex-col items-center rounded-sm border border-slate-800 bg-slate-900 px-2 py-2 text-center text-white hover:bg-slate-700"
                >
                  <span className="text-sm font-semibold">{h.number}</span>
                  <span className="text-[10px] text-slate-300">{h.label}</span>
                </a>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full rounded-sm border border-slate-200 bg-white py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="mb-1.5 text-xs font-medium text-slate-600">Select reason</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setMessage(r)}
                    className={`rounded-sm border px-2.5 py-1 text-xs font-medium transition ${
                      message === r
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-red-200 hover:bg-red-50'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Optional note for our safety team..."
              className="w-full rounded-sm border border-slate-200 px-3 py-2 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
            />

            <button
              type="button"
              disabled={sending}
              onClick={handleSendSos}
              className="flex w-full items-center justify-center gap-2 rounded-sm bg-red-600 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldAlert className="h-4 w-4" />
              )}
              {sending ? 'Sending alert...' : 'Send SOS Alert'}
            </button>

            <div className="border-t border-slate-200 pt-3">
              <p className="mb-2 text-center text-[11px] font-medium text-slate-500">
                Direct emergency numbers
              </p>
              <div className="grid grid-cols-3 gap-2">
                {HELPLINES.map((h) => (
                  <a
                    key={h.number}
                    href={`tel:${h.number}`}
                    className="flex flex-col items-center rounded-sm border border-slate-200 bg-slate-50 px-2 py-2 text-center text-slate-800 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                  >
                    <span className="text-sm font-semibold">{h.number}</span>
                    <span className="text-[10px] text-slate-500">{h.label}</span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
