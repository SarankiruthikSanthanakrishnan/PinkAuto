import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle2, Loader2, Mail, MessageSquareHeart, Star } from 'lucide-react';
import { apiRequest, formatApiError } from '../lib/api.js';
import { formatDateTime } from '../lib/utils.js';
import { useRealtimeEvent } from '../context/RealtimeContext.jsx';
import { StarRating } from './StarRating.jsx';
import { StatusBadge } from './StatusBadge.jsx';

export function AdminFeedbackPanel() {
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState([]);
  const [messages, setMessages] = useState([]);
  const [updatingId, setUpdatingId] = useState(null);

  const loadFeedback = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const [revRes, msgRes] = await Promise.all([
        apiRequest('/feedback/admin/reviews'),
        apiRequest('/feedback/admin/contact'),
      ]);
      setReviews(revRes.reviews || []);
      setMessages(msgRes.messages || []);
    } catch (err) {
      if (!silent) toast.error(formatApiError(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFeedback();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadFeedback]);

  useRealtimeEvent('feedback:updated', () => {
    loadFeedback({ silent: true });
  });

  const handleUpdateContact = async (id, status) => {
    setUpdatingId(id);
    try {
      const res = await apiRequest(`/feedback/admin/contact/${id}`, {
        method: 'PATCH',
        body: { status },
      });
      toast.success(res.message || 'Status updated.');
      await loadFeedback({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-xs text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#ffb7c5]" />
        Loading reviews and contact messages...
      </div>
    );
  }

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length).toFixed(1)
      : '0.0';

  return (
    <div className="mt-4 space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-3">
        <div className="rounded-sm border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Average Rating</p>
          <p className="mt-1 flex items-center gap-1.5 text-xl font-semibold text-slate-900">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            {avgRating} / 5
          </p>
        </div>
        <div className="rounded-sm border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Total Reviews</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">{reviews.length}</p>
        </div>
        <div className="rounded-sm border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Contact Inquiries</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">
            {messages.length}
            <span className="ml-2 text-xs font-medium text-amber-700">
              {messages.filter((m) => m.status === 'new').length} new
            </span>
          </p>
        </div>
      </div>

      {/* Reviews */}
      <section className="min-w-0 rounded-sm border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <MessageSquareHeart className="h-4 w-4 text-rose-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            Passenger Reviews & Star Ratings ({reviews.length})
          </h2>
        </div>

        {reviews.length === 0 ? (
          <div className="rounded-sm border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
            No reviews submitted yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {reviews.map((r) => (
              <div
                key={r.id}
                className="min-w-0 rounded-sm border border-slate-200 bg-slate-50/50 p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{r.authorName}</p>
                    <p className="text-[11px] text-slate-500">{r.authorEmail}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StarRating value={r.rating} readOnly size="sm" />
                    <span className="rounded-sm border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium capitalize text-slate-600">
                      {r.reviewType === 'ride'
                        ? `Ride ${r.rideCode || ''}`
                        : 'PinkPath Platform'}
                    </span>
                  </div>
                </div>
                {r.comment && (
                  <p className="mt-2 break-words leading-relaxed text-slate-700">{r.comment}</p>
                )}
                <p className="mt-2 text-[10px] text-slate-400">{formatDateTime(r.createdAt)}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Contact Messages */}
      <section className="min-w-0 rounded-sm border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <Mail className="h-4 w-4 text-rose-600" />
          <h2 className="text-sm font-semibold text-slate-900">
            Landing Page Contact Messages ({messages.length})
          </h2>
        </div>

        {messages.length === 0 ? (
          <div className="rounded-sm border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
            No contact inquiries received yet.
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className="min-w-0 rounded-sm border border-slate-200 bg-slate-50/40 p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-slate-900">{m.subject}</p>
                      <StatusBadge
                        status={
                          m.status === 'resolved'
                            ? 'completed'
                            : m.status === 'read'
                            ? 'accepted'
                            : 'pending'
                        }
                        label={m.status}
                      />
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {m.fullName} ·{' '}
                      <a href={`mailto:${m.email}`} className="underline hover:text-slate-900">
                        {m.email}
                      </a>
                      {m.phone ? ` · ${m.phone}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {m.status === 'new' && (
                      <button
                        type="button"
                        disabled={updatingId === m.id}
                        onClick={() => handleUpdateContact(m.id, 'read')}
                        className="rounded-sm border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      >
                        Mark Read
                      </button>
                    )}
                    {m.status !== 'resolved' && (
                      <button
                        type="button"
                        disabled={updatingId === m.id}
                        onClick={() => handleUpdateContact(m.id, 'resolved')}
                        className="inline-flex items-center gap-1 rounded-sm bg-[#ffb7c5] px-2.5 py-1 text-[11px] font-medium text-slate-900 hover:bg-[#ffa0b3] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-2 break-words leading-relaxed text-slate-700">{m.message}</p>
                <p className="mt-2 text-[10px] text-slate-400">{formatDateTime(m.createdAt)}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
