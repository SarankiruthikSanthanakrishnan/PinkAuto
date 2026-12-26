import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Car,
  FileText,
  KeyRound,
  Loader2,
  MapPin,
  Navigation,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtimeEvent } from '../context/RealtimeContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { RideMap } from '../components/RideMap.jsx';
import { SosButton } from '../components/SosButton.jsx';
import { PinkInput } from '../components/PinkInput.jsx';
import { CustomerInvoiceModal } from '../components/CustomerInvoiceModal.jsx';
import { StarRating } from '../components/StarRating.jsx';
import { parseDecimal } from '../lib/parsers.js';
import { apiRequest, formatApiError } from '../lib/api.js';
import {
  formatCurrency,
  formatDateTime,
  formatRiderSummary,
  getRoleHomePath,
  splitAddressLines,
} from '../lib/utils.js';

export function RideDetailPage() {
  const { rideId } = useParams();
  const { user } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [otpInput, setOtpInput] = useState('');
  const [finalFareInput, setFinalFareInput] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('paid');
  const [cancelReason, setCancelReason] = useState('');
  const [updating, setUpdating] = useState(false);
  const [invoiceData, setInvoiceData] = useState(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);
  const [rideReview, setRideReview] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadRide = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiRequest(`/rides/${rideId}`);
      setData(res);
      setFinalFareInput(String(res.ride.finalFare || res.ride.estimatedFare));
    } catch (err) {
      if (!silent) toast.error(formatApiError(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [rideId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadRide();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadRide]);

  useRealtimeEvent(['ride:updated', 'invoice:generated'], (event) => {
    if (!event?.payload?.rideId || String(event.payload.rideId) === String(rideId)) {
      loadRide({ silent: true });
    }
  });

  const handleOpenInvoice = async () => {
    setLoadingInvoice(true);
    try {
      const res = await apiRequest(`/invoices/ride/${rideId}`);
      setInvoiceData(res.invoice);
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setLoadingInvoice(false);
    }
  };

  useEffect(() => {
    if (data?.ride?.status !== 'completed') return undefined;
    let active = true;
    apiRequest(`/feedback/reviews/ride/${rideId}`)
      .then((res) => {
        if (active) setRideReview(res.review || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [data?.ride?.status, rideId]);

  const handleSubmitRideReview = async (e) => {
    e.preventDefault();
    if (!reviewRating) {
      toast.error('Please select a star rating.');
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await apiRequest('/feedback/reviews', {
        method: 'POST',
        body: {
          reviewType: 'ride',
          rideId: Number(rideId),
          rating: reviewRating,
          comment: reviewComment.trim(),
        },
      });
      setRideReview({
        ...res.review,
        authorName: user?.fullName || 'You',
      });
      setReviewComment('');
      toast.success(res.message || 'Thank you for rating your ride!');
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setSubmittingReview(false);
    }
  };

  useRealtimeEvent('driver:location', (event) => {
    const p = event?.payload;
    if (!p) return;
    setData((prev) => {
      if (!prev?.driver || Number(prev.driver.id) !== Number(p.driverId)) return prev;
      return {
        ...prev,
        driver: {
          ...prev.driver,
          currentLat: p.lat,
          currentLng: p.lng,
          isOnline: p.isOnline ?? prev.driver.isOnline,
          locationUpdatedAt: p.updatedAt || prev.driver.locationUpdatedAt,
        },
      };
    });
  });

  const updateStatus = async (payload) => {
    setUpdating(true);
    try {
      const res = await apiRequest(`/rides/${rideId}/status`, {
        method: 'PATCH',
        body: payload,
      });
      toast.success(res.message);
      setOtpInput('');
      setCancelReason('');
      await loadRide({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setUpdating(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-rose-600" />
      </div>
    );
  }

  const ride = data?.ride;
  const isDriver = user?.userType === 'driver';
  const isPassenger = user?.userType === 'passenger';
  const canCancel = ride && ['requested', 'accepted', 'arrived'].includes(ride.status);

  return (
    <div className="w-full px-4 pb-20 pt-5 sm:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          to={getRoleHomePath(user?.userType)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-rose-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to dashboard
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {ride?.status === 'completed' && (
            <button
              type="button"
              disabled={loadingInvoice}
              onClick={handleOpenInvoice}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#ffb7c5] px-3 py-2 text-xs font-medium text-slate-900 transition hover:bg-[#ffa0b3] disabled:opacity-60"
            >
              {loadingInvoice ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileText className="h-3.5 w-3.5" />
              )}
              Customer Invoice
            </button>
          )}
          {ride && (isPassenger || isDriver) && (
            <SosButton rideId={ride.id} label="SOS Help" />
          )}
        </div>
      </div>

      {ride && (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="rounded-sm border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-slate-800">{ride.rideCode}</span>
                  <StatusBadge status={ride.status} />
                  <StatusBadge status={ride.paymentStatus} label={`Payment: ${ride.paymentStatus}`} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Booked {formatDateTime(ride.createdAt)} • Pink Auto •{' '}
                  {formatRiderSummary(ride.coPassengerCount)} • {ride.paymentMethod.toUpperCase()}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-slate-500">
                  {ride.finalFare ? 'Final Fare' : 'Estimated Fare'}
                </p>
                <p className="text-2xl font-semibold text-slate-900">
                  {formatCurrency(ride.finalFare || ride.estimatedFare)}
                </p>
                {Number(ride.discountAmount || 0) > 0 && (
                  <p className="text-[11px] font-medium text-emerald-700">
                    Saved {formatCurrency(ride.discountAmount)}
                    {ride.appliedOfferCode ? ` (${ride.appliedOfferCode})` : ''}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-sm bg-slate-50 p-3.5 ring-1 ring-slate-200">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <MapPin className="h-3.5 w-3.5" /> Pickup
                </p>
                <div className="mt-1 space-y-0.5 text-xs text-slate-600">
                  {splitAddressLines(ride.pickupAddress).map((line, idx) => (
                    <p
                      key={idx}
                      className={idx === 0 ? 'text-sm font-semibold text-slate-900' : ''}
                    >
                      {line}
                    </p>
                  ))}
                </div>
                <p className="mt-1 font-mono text-[11px] text-slate-400">
                  {ride.pickupLat}, {ride.pickupLng}
                </p>
              </div>
              <div className="rounded-sm bg-slate-50 p-3.5 ring-1 ring-slate-200">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                  <Navigation className="h-3.5 w-3.5" /> Dropoff
                </p>
                <div className="mt-1 space-y-0.5 text-xs text-slate-600">
                  {splitAddressLines(ride.dropoffAddress).map((line, idx) => (
                    <p
                      key={idx}
                      className={idx === 0 ? 'text-sm font-semibold text-slate-900' : ''}
                    >
                      {line}
                    </p>
                  ))}
                </div>
                <p className="mt-1 font-mono text-[11px] text-slate-400">
                  {ride.dropoffLat}, {ride.dropoffLng} • {ride.distanceKm} km
                </p>
              </div>
            </div>

            {ride.otp &&
              ['requested', 'accepted', 'arrived'].includes(ride.status) &&
              (isPassenger || user?.userType === 'admin') && (
                <div className="mt-4 flex items-center justify-between rounded-sm border border-[#ffb7c5] bg-[#fff5f7] px-4 py-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-800">
                    <KeyRound className="h-4 w-4 text-rose-600" />
                    Pickup Start OTP (share only when the driver arrives)
                  </div>
                  <span className="font-mono text-xl font-semibold tracking-widest text-slate-900">
                    {ride.otp}
                  </span>
                </div>
              )}

            {ride.status === 'started' && (
              <div className="mt-4 flex items-center gap-2 rounded-sm border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs font-medium text-emerald-800">
                <KeyRound className="h-4 w-4 text-emerald-600" />
                Pickup OTP verified — ride in progress
              </div>
            )}

            {ride.cancellationReason && (
              <p className="mt-4 rounded-sm bg-rose-50 p-3 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
                Cancellation reason: {ride.cancellationReason}
              </p>
            )}
          </div>

          {/* Route Map (with live driver position + saved completed trail) */}
          <div className="space-y-2">
            {ride.status === 'completed' && ride.actualDistanceKm && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs text-emerald-800">
                <span className="font-medium">Completed trip map saved</span>
                <span>
                  Actual distance: <span className="font-semibold">{ride.actualDistanceKm} km</span>
                  {Array.isArray(ride.routePath) && ride.routePath.length >= 2
                    ? ` · ${ride.routePath.length} GPS points`
                    : ''}
                </span>
              </div>
            )}
            <RideMap
              pickup={{ address: ride.pickupAddress, lat: ride.pickupLat, lng: ride.pickupLng }}
              dropoff={{ address: ride.dropoffAddress, lat: ride.dropoffLat, lng: ride.dropoffLng }}
              driverOrigin={
                data.driver &&
                data.driver.currentLat !== null &&
                data.driver.currentLng !== null
                  ? { lat: data.driver.currentLat, lng: data.driver.currentLng }
                  : null
              }
              showDriverToPickupFirst={['accepted', 'arrived'].includes(ride.status)}
              drivers={
                data.driver &&
                ['accepted', 'arrived', 'started'].includes(ride.status) &&
                data.driver.currentLat !== null &&
                data.driver.currentLng !== null
                  ? [
                      {
                        driverId: data.driver.id,
                        fullName: data.driver.fullName,
                        lat: data.driver.currentLat,
                        lng: data.driver.currentLng,
                        vehicle: data.vehicle,
                      },
                    ]
                  : []
              }
              recordedPath={Array.isArray(ride.routePath) ? ride.routePath : []}
              heightClass="h-64 sm:h-80"
            />
          </div>

          {/* Parties */}
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-sm border border-slate-200 bg-white p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
                <UserRound className="h-3.5 w-3.5" /> Passenger
              </p>
              <p className="mt-2 text-sm font-bold text-slate-900">
                {data.passenger?.fullName || '—'}
              </p>
              <p className="text-xs text-slate-500">{data.passenger?.phone || '—'}</p>
            </div>
            <div className="rounded-sm border border-slate-200 bg-white p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
                <UserRound className="h-3.5 w-3.5" /> Driver
              </p>
              <p className="mt-2 text-sm font-bold text-slate-900">
                {data.driver?.fullName || 'Not assigned yet'}
              </p>
              <p className="text-xs text-slate-500">{data.driver?.phone || '—'}</p>
            </div>
            <div className="rounded-sm border border-slate-200 bg-white p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
                <Car className="h-3.5 w-3.5" /> Vehicle
              </p>
              {data.vehicle ? (
                <>
                  <p className="mt-2 font-mono text-sm font-bold text-slate-900">
                    {data.vehicle.registrationNumber}
                  </p>
                  <p className="text-xs text-slate-500">
                    {data.vehicle.color} {data.vehicle.make} {data.vehicle.model}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-slate-400">Pending</p>
              )}
            </div>
          </div>

          {/* Driver Controls */}
          {isDriver && ['accepted', 'arrived', 'started'].includes(ride.status) && (
            <div className="rounded-sm border border-slate-200 bg-white p-5">
              <h2 className="text-base font-bold text-slate-900">Update Ride Status</h2>

              {ride.status === 'accepted' && (
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => updateStatus({ status: 'arrived', note: 'Driver arrived at pickup' })}
                  className="mt-4 inline-flex items-center gap-2 rounded-sm bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {updating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Mark Arrived at Pickup
                </button>
              )}

              {ride.status === 'arrived' && (
                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Passenger 4-Digit OTP
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="1234"
                      className="w-36 rounded-sm border border-slate-200 px-3.5 py-2.5 font-mono text-sm tracking-widest outline-none focus:border-rose-400"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={updating || otpInput.length !== 4}
                    onClick={() => updateStatus({ status: 'started', otp: otpInput })}
                    className="inline-flex items-center gap-2 rounded-sm bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {updating && <Loader2 className="h-4 w-4 animate-spin" />}
                    Verify OTP & Start Ride
                  </button>
                </div>
              )}

              {ride.status === 'started' && (
                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <div className="w-40">
                    <PinkInput
                      label="Final Fare (INR)"
                      numericMode="decimal"
                      prefix="₹"
                      value={finalFareInput}
                      onChange={(e) => setFinalFareInput(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Payment Status
                    </label>
                    <select
                      value={paymentStatus}
                      onChange={(e) => setPaymentStatus(e.target.value)}
                      className="rounded-sm border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400"
                    >
                      <option value="paid">Paid</option>
                      <option value="pending">Pending</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() =>
                      updateStatus({
                        status: 'completed',
                        finalFare: parseDecimal(finalFareInput, Number(ride.estimatedFare)),
                        paymentStatus,
                      })
                    }
                    className="inline-flex items-center gap-2 rounded-sm bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {updating && <Loader2 className="h-4 w-4 animate-spin" />}
                    Complete Ride
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Cancellation Box */}
          {canCancel && (isPassenger || isDriver) && (
            <div className="rounded-sm border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-bold text-slate-900">Cancel Ride</h2>
              <div className="mt-3 flex flex-wrap gap-3">
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Enter cancellation reason"
                  className="flex-1 rounded-sm border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-rose-400"
                />
                <button
                  type="button"
                  disabled={updating || !cancelReason.trim()}
                  onClick={() => updateStatus({ status: 'cancelled', reason: cancelReason.trim() })}
                  className="rounded-sm bg-[#ffb7c5] px-4 py-2 text-xs font-bold text-slate-900 hover:bg-[#ffa0b3] disabled:opacity-50"
                >
                  Cancel Ride
                </button>
              </div>
            </div>
          )}

          {/* Completed Ride Review & Star Rating */}
          {ride.status === 'completed' && (rideReview || isPassenger) && (
            <div className="rounded-sm border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {rideReview ? 'Ride Review & Rating' : 'Rate & Review Your Ride'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {rideReview
                      ? 'Feedback recorded for this completed Pink Auto trip.'
                      : 'How was your trip? Share your star rating and experience with PinkPath.'}
                  </p>
                </div>
                {rideReview && <StarRating value={rideReview.rating} readOnly showLabel />}
              </div>

              {rideReview ? (
                <div className="mt-3 rounded-sm border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs text-slate-700">
                  {rideReview.comment ? (
                    <p className="leading-relaxed">{rideReview.comment}</p>
                  ) : (
                    <p className="italic text-slate-500">Rated {rideReview.rating} out of 5 stars.</p>
                  )}
                  <p className="mt-2 text-[10px] text-slate-500">
                    By {rideReview.authorName || 'Passenger'} · {formatDateTime(rideReview.createdAt)}
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmitRideReview} className="mt-4 space-y-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Your Star Rating
                    </label>
                    <StarRating
                      value={reviewRating}
                      onChange={setReviewRating}
                      size="lg"
                      showLabel
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Review Comment (optional)
                    </label>
                    <textarea
                      rows={3}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share how safe, punctual, and comfortable your Pink Auto ride was..."
                      className="w-full rounded-sm border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#ffb7c5]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="inline-flex items-center gap-1.5 rounded-sm bg-[#ffb7c5] px-4 py-2 text-xs font-medium text-slate-900 transition hover:bg-[#ffa0b3] disabled:opacity-60"
                  >
                    {submittingReview && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Submit Ride Review
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Status Timeline */}
          <div className="rounded-sm border border-slate-200 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900">Status History</h2>
            <div className="mt-4 space-y-3">
              {(data.statusHistory || []).map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-slate-50 px-4 py-2.5 ring-1 ring-slate-100"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={entry.toStatus} />
                    <span className="text-xs text-slate-700">{entry.note || 'Status changed'}</span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {formatDateTime(entry.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <CustomerInvoiceModal invoice={invoiceData} onClose={() => setInvoiceData(null)} />
    </div>
  );
}
