import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowUpDown,
  Car,
  Clock,
  KeyRound,
  Loader2,
  MapPin,
  Navigation,
  ScanFace,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtimeEvent } from '../context/RealtimeContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { Modal } from '../components/Modal.jsx';
import { RideMap } from '../components/RideMap.jsx';
import { PlaceSearchInput } from '../components/PlaceSearchInput.jsx';
import { SosButton } from '../components/SosButton.jsx';
import { PinkInput } from '../components/PinkInput.jsx';
import { StarRating } from '../components/StarRating.jsx';
import { parseDecimal } from '../lib/parsers.js';
import driverIconUrl from '../assets/pinkpath-driver-icon.jpg';
import { apiRequest, formatApiError } from '../lib/api.js';
import { reverseGeocode } from '../lib/googleMaps.js';
import {
  cn,
  estimateAutoFare,
  estimateDistanceKm,
  formatCurrency,
  formatDateTime,
  formatOfferBadge,
  formatRiderSummary,
  QUICK_LOCATIONS,
} from '../lib/utils.js';

const STATUS_FILTERS = ['', 'requested', 'accepted', 'arrived', 'started', 'completed', 'cancelled'];

const CO_PASSENGER_OPTIONS = [
  { value: 0, title: 'Solo', sub: '1 rider' },
  { value: 1, title: '+1', sub: '2 riders' },
  { value: 2, title: '+2', sub: '3 riders' },
];

export function PassengerDashboard() {
  const { user, profile, refreshMe } = useAuth();
  const isFaceVerified = Boolean(user?.faceVerified && user?.faceVerificationStatus === 'verified');

  // Booking state
  const [pickupAddress, setPickupAddress] = useState(QUICK_LOCATIONS[0].label);
  const [pickupLat, setPickupLat] = useState(String(QUICK_LOCATIONS[0].lat));
  const [pickupLng, setPickupLng] = useState(String(QUICK_LOCATIONS[0].lng));
  const [dropoffAddress, setDropoffAddress] = useState(QUICK_LOCATIONS[1].label);
  const [dropoffLat, setDropoffLat] = useState(String(QUICK_LOCATIONS[1].lat));
  const [dropoffLng, setDropoffLng] = useState(String(QUICK_LOCATIONS[1].lng));
  const [coPassengerCount, setCoPassengerCount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [notes, setNotes] = useState('');
  const [showCoords, setShowCoords] = useState(false);
  const [routeInfo, setRouteInfo] = useState(null);
  const [onlineDrivers, setOnlineDrivers] = useState([]);
  const [fareConfig, setFareConfig] = useState(null);
  const [activeOffers, setActiveOffers] = useState([]);
  const [offerInput, setOfferInput] = useState('');
  const [appliedOffer, setAppliedOffer] = useState(null);
  const [offerMessage, setOfferMessage] = useState({ type: '', text: '' });
  const [applyingOffer, setApplyingOffer] = useState(false);
  const [booking, setBooking] = useState(false);

  // Rides state
  const [rides, setRides] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loadingRides, setLoadingRides] = useState(true);

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [serviceZones, setServiceZones] = useState([]);

  // General PinkPath platform review state
  const [platformRating, setPlatformRating] = useState(5);
  const [platformComment, setPlatformComment] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const fetchRides = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoadingRides(true);
    }
    try {
      const qs = statusFilter ? `?status=${statusFilter}&limit=50` : '?limit=50';
      const data = await apiRequest(`/rides/my${qs}`);
      setRides(data.rides || []);
    } catch (err) {
      if (!silent) toast.error(formatApiError(err));
    } finally {
      if (!silent) setLoadingRides(false);
    }
  }, [statusFilter]);

  const fetchPricing = useCallback(() => {
    apiRequest('/pricing/fare')
      .then((res) => setFareConfig(res.fare || null))
      .catch(() => {});
    apiRequest('/pricing/offers')
      .then((res) => setActiveOffers(res.offers || []))
      .catch(() => {});
  }, []);

  const fetchZones = useCallback(() => {
    apiRequest('/zones/active')
      .then((res) => setServiceZones(res.zones || []))
      .catch(() => {});
  }, []);

  const fetchOnlineDrivers = useCallback(() => {
    const qs = new URLSearchParams();
    if (Number.isFinite(Number(pickupLat)) && Number.isFinite(Number(pickupLng))) {
      qs.set('pickupLat', pickupLat);
      qs.set('pickupLng', pickupLng);
    }
    apiRequest(`/drivers/online?${qs.toString()}`)
      .then((res) => setOnlineDrivers(res.drivers || []))
      .catch(() => {});
  }, [pickupLat, pickupLng]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRides();
      fetchPricing();
      fetchZones();
      fetchOnlineDrivers();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchRides, fetchPricing, fetchZones, fetchOnlineDrivers]);

  useRealtimeEvent('zones:updated', () => {
    fetchZones();
  });

  useRealtimeEvent(['ride:updated', 'face:updated'], () => {
    fetchRides({ silent: true });
    refreshMe();
  });

  useRealtimeEvent('pricing:updated', () => {
    fetchPricing();
  });

  useRealtimeEvent(['driver:location', 'driver:updated'], () => {
    fetchOnlineDrivers();
  });

  const haversineDistanceKm = useMemo(
    () => estimateDistanceKm(pickupLat, pickupLng, dropoffLat, dropoffLng),
    [pickupLat, pickupLng, dropoffLat, dropoffLng]
  );

  const distanceKm = routeInfo?.distanceKm ?? haversineDistanceKm;
  const baseFareEstimate = useMemo(
    () => estimateAutoFare(distanceKm, fareConfig, coPassengerCount),
    [distanceKm, fareConfig, coPassengerCount]
  );

  const discountEstimate = useMemo(() => {
    if (!appliedOffer) return 0;
    const minFare = Number(appliedOffer.minRideFare || 0);
    if (baseFareEstimate < minFare) return 0;
    const val = Number(appliedOffer.discountValue || 0);
    let discount = appliedOffer.discountType === 'percentage' ? (baseFareEstimate * val) / 100 : val;
    if (appliedOffer.discountType === 'percentage' && appliedOffer.maxDiscount) {
      discount = Math.min(discount, Number(appliedOffer.maxDiscount));
    }
    return Number(Math.min(discount, baseFareEstimate).toFixed(2));
  }, [appliedOffer, baseFareEstimate]);

  const fareEstimate = useMemo(
    () => Number(Math.max(0, baseFareEstimate - discountEstimate).toFixed(2)),
    [baseFareEstimate, discountEstimate]
  );

  const handleApplyOffer = async (codeOverride) => {
    const code = (codeOverride ?? offerInput).trim().toUpperCase();
    if (!code) return;
    setOfferMessage({ type: '', text: '' });
    setApplyingOffer(true);
    try {
      const res = await apiRequest('/pricing/offers/validate', {
        method: 'POST',
        body: { code, rideFare: baseFareEstimate },
      });
      setAppliedOffer(res.offer);
      setOfferInput(res.offer.code);
      setOfferMessage({ type: '', text: '' });
      toast.success(`Applied ${res.offer.code} — saved ${formatCurrency(res.discountAmount)}`);
    } catch (err) {
      setAppliedOffer(null);
      setOfferMessage({ type: 'error', text: formatApiError(err) });
      toast.error(formatApiError(err));
    } finally {
      setApplyingOffer(false);
    }
  };

  const activeRide = rides.find((r) =>
    ['requested', 'accepted', 'arrived', 'started'].includes(r.status)
  );

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Location is not available on this device.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setPickupLat(String(lat));
        setPickupLng(String(lng));
        try {
          const resolved = await reverseGeocode(lat, lng);
          setPickupAddress(resolved);
        } catch {
          setPickupAddress('Current GPS Location');
        }
      },
      () => {
        toast.error('Could not read GPS location. Tap the map to pin your pickup spot.');
      }
    );
  };

  const swapLocations = () => {
    setPickupAddress(dropoffAddress);
    setPickupLat(dropoffLat);
    setPickupLng(dropoffLng);
    setDropoffAddress(pickupAddress);
    setDropoffLat(pickupLat);
    setDropoffLng(pickupLng);
  };

  const applyPreset = (target, preset) => {
    if (target === 'pickup') {
      setPickupAddress(preset.label);
      setPickupLat(String(preset.lat));
      setPickupLng(String(preset.lng));
    } else {
      setDropoffAddress(preset.label);
      setDropoffLat(String(preset.lat));
      setDropoffLng(String(preset.lng));
    }
  };

  const findZoneForPoint = (latVal, lngVal) => {
    if (!serviceZones.length) return { allowed: true, zone: null };
    const lat = parseDecimal(latVal, NaN);
    const lng = parseDecimal(lngVal, NaN);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { allowed: false, zone: null };
    let matched = null;
    for (const z of serviceZones) {
      const dist = estimateDistanceKm(lat, lng, z.centerLat, z.centerLng);
      if (dist <= Number(z.radiusKm)) {
        matched = z;
        break;
      }
    }
    return { allowed: Boolean(matched), zone: matched };
  };

  const pickupZoneCheck = findZoneForPoint(pickupLat, pickupLng);
  const dropoffZoneCheck = findZoneForPoint(dropoffLat, dropoffLng);
  const activeZoneNames = serviceZones.map((z) => z.name).join(', ');
  const isRouteInZone =
    serviceZones.length === 0 || (pickupZoneCheck.allowed && dropoffZoneCheck.allowed);

  const handleBookRide = async (e) => {
    e.preventDefault();
    if (serviceZones.length > 0 && !pickupZoneCheck.allowed) {
      toast.error(
        `Pickup location is outside PinkPath service zones. Choose a spot inside: ${activeZoneNames}.`,
        { duration: 5000 }
      );
      return;
    }
    if (serviceZones.length > 0 && !dropoffZoneCheck.allowed) {
      toast.error(
        `Dropoff location is outside PinkPath service zones. Choose a spot inside: ${activeZoneNames}.`,
        { duration: 5000 }
      );
      return;
    }
    setBooking(true);
    try {
      const data = await apiRequest('/rides', {
        method: 'POST',
        body: {
          pickupAddress: pickupAddress.trim(),
          pickupLat: parseDecimal(pickupLat),
          pickupLng: parseDecimal(pickupLng),
          dropoffAddress: dropoffAddress.trim(),
          dropoffLat: parseDecimal(dropoffLat),
          dropoffLng: parseDecimal(dropoffLng),
          vehicleType: 'auto',
          coPassengerCount,
          paymentMethod,
          ...(appliedOffer ? { offerCode: appliedOffer.code } : {}),
          notes: notes.trim() || undefined,
        },
      });
      toast.success(`Ride ${data.ride.rideCode} requested! Pickup OTP: ${data.ride.otp}`);
      setNotes('');
      setAppliedOffer(null);
      setOfferInput('');
      setOfferMessage({ type: '', text: '' });
      await Promise.all([fetchRides({ silent: true }), refreshMe()]);
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setBooking(false);
    }
  };

  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiRequest(`/rides/${cancelTarget.id}/status`, {
        method: 'PATCH',
        body: { status: 'cancelled', reason: cancelReason.trim() },
      });
      toast.success(`Ride ${cancelTarget.rideCode} cancelled.`);
      setCancelTarget(null);
      setCancelReason('');
      await fetchRides({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="w-full px-4 pb-20 pt-5 sm:px-6">
      {/* Compact Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 sm:text-xl">
            Good to see you, {user?.fullName?.split(' ')[0]}
          </h1>
          <p className="text-xs text-slate-500">
            Book a women-only Pink Auto, pick co-passengers, and track your trip.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-sm border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600">
            {profile?.totalRides ?? rides.length} total rides
          </span>
        </div>
      </div>

      {/* Face Verification Notice */}
      {!isFaceVerified && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-amber-200 border-l-4 border-l-amber-500 bg-amber-50/70 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <ScanFace className="h-4 w-4 shrink-0 text-amber-700" />
            <p className="text-xs text-amber-900">
              <span className="font-semibold">
                Face verification is {user?.faceVerificationStatus}.
              </span>{' '}
              Complete verification to request rides.
            </p>
          </div>
          <Link
            to="/verify-face"
            className="rounded-sm bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
          >
            Verify now
          </Link>
        </div>
      )}

      {/* Calm Zoho/Freshworks-style Active Ride Bar */}
      {activeRide && (
        <div className="mt-4 rounded-sm border border-slate-200 border-l-4 border-l-rose-600 bg-white px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Active Ride
                </span>
                <span className="font-mono text-xs font-semibold text-slate-800">
                  {activeRide.rideCode}
                </span>
                <StatusBadge status={activeRide.status} />
              </div>
              <p className="truncate text-sm font-semibold text-slate-900">
                {activeRide.pickupAddress}{' '}
                <span className="mx-1 font-normal text-slate-400">→</span>{' '}
                {activeRide.dropoffAddress}
              </p>
              <p className="text-xs text-slate-500">
                {formatRiderSummary(activeRide.coPassengerCount)} ·{' '}
                {activeRide.driver
                  ? `Driver: ${activeRide.driver.fullName} (${activeRide.driver.phone})`
                  : 'Waiting for a verified driver to accept'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeRide.otp &&
                ['requested', 'accepted', 'arrived'].includes(activeRide.status) && (
                  <div className="rounded-sm border border-slate-200 bg-slate-50 px-3 py-1.5 text-center">
                    <p className="flex items-center justify-center gap-1 text-[10px] font-medium uppercase text-slate-500">
                      <KeyRound className="h-2.5 w-2.5" /> OTP
                    </p>
                    <p className="font-mono text-sm font-semibold tracking-widest text-slate-900">
                      {activeRide.otp}
                    </p>
                  </div>
                )}
              <Link
                to={`/rides/${activeRide.id}`}
                className="rounded-sm border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50"
              >
                Track
              </Link>
              <SosButton rideId={activeRide.id} label="SOS" />
            </div>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Booking Form Panel */}
        <section className="order-2 min-w-0 lg:order-1 lg:col-span-5">
          <div className="rounded-sm border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div className="flex items-center gap-2">
                <Car className="h-4 w-4 text-rose-600" />
                <h2 className="text-sm font-semibold text-slate-900">Book a Pink Auto</h2>
              </div>
              <button
                type="button"
                onClick={swapLocations}
                className="inline-flex items-center gap-1 rounded-sm border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
              >
                <ArrowUpDown className="h-3 w-3" />
                Swap
              </button>
            </div>

            <form onSubmit={handleBookRide} className="space-y-4 p-4">
              {/* Pickup */}
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                  Pickup location
                </label>
                <PlaceSearchInput
                  required
                  value={pickupAddress}
                  onChange={setPickupAddress}
                  onPlaceSelect={({ address, lat, lng }) => {
                    setPickupAddress(address);
                    setPickupLat(String(lat));
                    setPickupLng(String(lng));
                  }}
                  iconColorClass="text-emerald-600"
                  className="rounded-sm bg-white py-2 text-[13px] focus:border-emerald-500 focus:ring-emerald-100"
                  placeholder="Search pickup location"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {QUICK_LOCATIONS.slice(0, 3).map((loc) => (
                    <button
                      key={`p-${loc.label}`}
                      type="button"
                      onClick={() => applyPreset('pickup', loc)}
                      className="rounded-sm border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 transition hover:border-slate-300 hover:bg-white"
                    >
                      {loc.label.split(',')[0]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dropoff */}
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <Navigation className="h-3.5 w-3.5 text-rose-600" />
                  Drop location
                </label>
                <PlaceSearchInput
                  required
                  value={dropoffAddress}
                  onChange={setDropoffAddress}
                  onPlaceSelect={({ address, lat, lng }) => {
                    setDropoffAddress(address);
                    setDropoffLat(String(lat));
                    setDropoffLng(String(lng));
                  }}
                  iconColorClass="text-rose-600"
                  className="rounded-sm bg-white py-2 text-[13px] focus:border-rose-500 focus:ring-rose-100"
                  placeholder="Search drop location"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {QUICK_LOCATIONS.slice(3).map((loc) => (
                    <button
                      key={`d-${loc.label}`}
                      type="button"
                      onClick={() => applyPreset('dropoff', loc)}
                      className="rounded-sm border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 transition hover:border-slate-300 hover:bg-white"
                    >
                      {loc.label.split(',')[0]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Collapsible Coordinates */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowCoords((s) => !s)}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-700"
                >
                  {showCoords ? 'Hide coordinates' : 'Edit exact coordinates'}
                </button>
                {showCoords && (
                  <div className="mt-2 grid grid-cols-2 gap-2 rounded-sm border border-slate-200 bg-slate-50 p-2.5">
                    <PinkInput
                      numericMode="signedDecimal"
                      size="sm"
                      required
                      value={pickupLat}
                      onChange={(e) => setPickupLat(e.target.value)}
                      placeholder="Pickup Lat"
                    />
                    <PinkInput
                      numericMode="signedDecimal"
                      size="sm"
                      required
                      value={pickupLng}
                      onChange={(e) => setPickupLng(e.target.value)}
                      placeholder="Pickup Lng"
                    />
                    <PinkInput
                      numericMode="signedDecimal"
                      size="sm"
                      required
                      value={dropoffLat}
                      onChange={(e) => setDropoffLat(e.target.value)}
                      placeholder="Drop Lat"
                    />
                    <PinkInput
                      numericMode="signedDecimal"
                      size="sm"
                      required
                      value={dropoffLng}
                      onChange={(e) => setDropoffLng(e.target.value)}
                      placeholder="Drop Lng"
                    />
                  </div>
                )}
              </div>

              {/* Co-passenger count */}
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <Users className="h-3.5 w-3.5 text-slate-500" />
                  Co-passengers (max 2)
                </label>
                <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-3">
                  {CO_PASSENGER_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCoPassengerCount(opt.value)}
                      className={cn(
                        'rounded-sm border px-2 py-2 text-center transition',
                        coPassengerCount === opt.value
                          ? 'border-rose-600 bg-rose-50 text-rose-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      )}
                    >
                      <p className="text-xs font-semibold">{opt.title}</p>
                      <p className="text-[10px] text-slate-500">{opt.sub}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Payment & Note */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Payment</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-sm border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-rose-500"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="wallet">Wallet</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Note</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Gate / landmark"
                    className="w-full rounded-sm border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              {/* Festival Offer / Promo Code */}
              <div className="space-y-2 rounded-sm border border-slate-200 bg-slate-50/70 p-3">
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <Tag className="h-3.5 w-3.5 text-rose-600" />
                  Festival offer / promo code
                </label>

                <div className="flex flex-col gap-1.5 min-[380px]:flex-row">
                  <input
                    type="text"
                    value={offerInput}
                    onChange={(e) => setOfferInput(e.target.value.toUpperCase())}
                    placeholder="Enter code (e.g. PONGAL20)"
                    className="min-w-0 flex-1 rounded-sm border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs uppercase outline-none focus:border-rose-500"
                  />
                  {appliedOffer ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedOffer(null);
                        setOfferInput('');
                        setOfferMessage({ type: '', text: '' });
                      }}
                      className="inline-flex items-center gap-1 rounded-sm border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      <X className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={applyingOffer || !offerInput.trim()}
                      onClick={() => handleApplyOffer()}
                      className="rounded-sm bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
                    >
                      {applyingOffer ? '...' : 'Apply'}
                    </button>
                  )}
                </div>

                {offerMessage.text && (
                  <p
                    className={cn(
                      'text-[11px] font-medium',
                      offerMessage.type === 'success' ? 'text-emerald-700' : 'text-rose-600'
                    )}
                  >
                    {offerMessage.text}
                  </p>
                )}

                {activeOffers.length > 0 && !appliedOffer && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {activeOffers.map((offer) => (
                      <button
                        key={offer.id}
                        type="button"
                        onClick={() => handleApplyOffer(offer.code)}
                        className="inline-flex items-center gap-1.5 rounded-sm border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 transition hover:bg-rose-100"
                      >
                        <span className="font-mono font-semibold">{offer.code}</span>
                        <span className="text-rose-600">· {formatOfferBadge(offer)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Fare Estimate Bar */}
              <div className="flex items-center justify-between rounded-sm border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-medium text-slate-700">
                    Pink Auto · {distanceKm} km
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {formatRiderSummary(coPassengerCount)}
                  </p>
                </div>
                <div className="text-right">
                  {discountEstimate > 0 ? (
                    <>
                      <p className="text-[11px] text-slate-400 line-through">
                        {formatCurrency(baseFareEstimate)}
                      </p>
                      <p className="text-lg font-bold text-emerald-700">
                        {formatCurrency(fareEstimate)}
                      </p>
                      <p className="text-[10px] font-medium text-emerald-600">
                        -{formatCurrency(discountEstimate)} saved
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-[10px] uppercase tracking-wide text-slate-500">
                        Est. Fare
                      </p>
                      <p className="text-lg font-bold text-slate-900">
                        {formatCurrency(fareEstimate)}
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Service Zone Status Indicator */}
              {serviceZones.length > 0 && (
                <div
                  className={cn(
                    'flex items-center justify-between gap-2 rounded-sm border px-3 py-1.5 text-[11px] font-medium',
                    isRouteInZone
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                      : 'border-red-200 bg-red-50/80 text-red-700'
                  )}
                >
                  <span>
                    {isRouteInZone
                      ? `Within service zone: ${pickupZoneCheck.zone?.name || activeZoneNames}`
                      : !pickupZoneCheck.allowed
                      ? 'Pickup is outside active service zones'
                      : 'Dropoff is outside active service zones'}
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={booking || !isFaceVerified}
                className="flex w-full items-center justify-center gap-2 rounded-sm bg-[#ffb7c5] px-4 py-2.5 text-sm font-medium text-slate-900 transition hover:bg-[#ffa0b3] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {booking && <Loader2 className="h-4 w-4 animate-spin" />}
                {isFaceVerified ? 'Request Pink Auto' : 'Complete Face Check to Book'}
              </button>
            </form>
          </div>
        </section>

        {/* Map Panel */}
        <section className="order-1 min-w-0 space-y-2 lg:order-2 lg:col-span-7">
          {onlineDrivers.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs">
              <span className="inline-flex items-center gap-2 font-medium text-emerald-800">
                <img
                  src={driverIconUrl}
                  alt="Online driver"
                  className="h-5 w-5 rounded-full border border-emerald-300 bg-white object-cover"
                />
                {onlineDrivers.length} Pink Auto{onlineDrivers.length === 1 ? '' : 's'} online nearby
              </span>
              {onlineDrivers[0]?.distanceKm !== null && onlineDrivers[0]?.distanceKm !== undefined && (
                <span className="text-emerald-700">
                  Nearest: {onlineDrivers[0].distanceKm} km (~{onlineDrivers[0].etaMinutes} min)
                </span>
              )}
            </div>
          )}

          <RideMap
            interactive
            pickup={{ address: pickupAddress, lat: pickupLat, lng: pickupLng }}
            dropoff={{ address: dropoffAddress, lat: dropoffLat, lng: dropoffLng }}
            drivers={onlineDrivers}
            zones={serviceZones}
            driverOrigin={(() => {
              // Only show Driver -> Pickup route ONCE a driver is actually assigned to the ride.
              if (activeRide?.driverId && ['accepted', 'arrived'].includes(activeRide.status)) {
                const assigned = onlineDrivers.find(
                  (d) => Number(d.driverId) === Number(activeRide.driverId)
                );
                if (
                  assigned?.lat !== null &&
                  assigned?.lat !== undefined &&
                  assigned?.lng !== null &&
                  assigned?.lng !== undefined
                ) {
                  return { lat: assigned.lat, lng: assigned.lng };
                }
              }
              return null;
            })()}
            showDriverToPickupFirst={Boolean(
              activeRide?.driverId && ['accepted', 'arrived'].includes(activeRide.status)
            )}
            onSelectPickup={({ address, lat, lng }) => {
              setPickupAddress(address);
              setPickupLat(String(lat));
              setPickupLng(String(lng));
            }}
            onSelectDropoff={({ address, lat, lng }) => {
              setDropoffAddress(address);
              setDropoffLat(String(lat));
              setDropoffLng(String(lng));
            }}
            onSwap={swapLocations}
            onLocateMe={useCurrentLocation}
            onRouteInfo={setRouteInfo}
            heightClass="h-72 sm:h-96 lg:h-[468px]"
          />
        </section>
      </div>

      {/* Rides History Table */}
      <section className="mt-5 rounded-sm border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Ride history</h2>
          <div className="flex flex-wrap gap-1">
            {STATUS_FILTERS.map((st) => (
              <button
                key={st || 'all'}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  'rounded-sm px-2.5 py-1 text-xs font-medium capitalize transition',
                  statusFilter === st
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                )}
              >
                {st || 'All'}
              </button>
            ))}
          </div>
        </div>

        {loadingRides ? (
          <div className="flex items-center justify-center py-12 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-rose-600" />
            Loading rides...
          </div>
        ) : rides.length === 0 ? (
          <div className="py-12 text-center">
            <Clock className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">No rides found</p>
            <p className="text-xs text-slate-500">Your booked Pink Auto trips will appear here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5">Ride</th>
                  <th className="px-4 py-2.5">Route</th>
                  <th className="px-4 py-2.5">Riders</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Fare</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rides.map((ride) => {
                  const canCancel = ['requested', 'accepted', 'arrived'].includes(ride.status);
                  return (
                    <tr key={ride.id} className="transition hover:bg-slate-50/60">
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="font-mono font-semibold text-slate-800">{ride.rideCode}</p>
                        <p className="text-[11px] text-slate-500">
                          {formatDateTime(ride.createdAt)}
                        </p>
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <p className="truncate font-medium text-slate-900">
                          {ride.pickupAddress} → {ride.dropoffAddress}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {ride.distanceKm} km · {ride.paymentMethod.toUpperCase()}
                          {ride.driver ? ` · ${ride.driver.fullName}` : ''}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {1 + (ride.coPassengerCount || 0)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={ride.status} />
                          {ride.otp &&
                            ['requested', 'accepted', 'arrived'].includes(ride.status) && (
                              <span className="font-mono text-[10px] font-semibold text-slate-600">
                                OTP {ride.otp}
                              </span>
                            )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">
                        <p>{formatCurrency(ride.finalFare || ride.estimatedFare)}</p>
                        {Number(ride.discountAmount || 0) > 0 && (
                          <p className="text-[10px] font-medium text-emerald-700">
                            -{formatCurrency(ride.discountAmount)} ({ride.appliedOfferCode})
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelTarget(ride);
                                setCancelReason('');
                              }}
                              className="rounded-sm border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                            >
                              Cancel
                            </button>
                          )}
                          <Link
                            to={`/rides/${ride.id}`}
                            className="rounded-sm border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            View
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* General PinkPath Review Card */}
      <section className="mt-5 rounded-sm border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Share Your Feedback About PinkPath
            </h2>
            <p className="text-xs text-slate-500">
              Help other women riders discover safe Pink Auto travel.
            </p>
          </div>
          <StarRating
            value={platformRating}
            onChange={setPlatformRating}
            showLabel
          />
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSubmittingFeedback(true);
            try {
              const res = await apiRequest('/feedback/reviews', {
                method: 'POST',
                body: {
                  reviewType: 'platform',
                  rating: platformRating,
                  comment: platformComment.trim(),
                },
              });
              setPlatformComment('');
              setPlatformRating(5);
              toast.success(res.message || 'Thank you for your PinkPath review!');
            } catch (err) {
              toast.error(formatApiError(err));
            } finally {
              setSubmittingFeedback(false);
            }
          }}
          className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end"
        >
          <input
            type="text"
            value={platformComment}
            onChange={(e) => setPlatformComment(e.target.value)}
            placeholder="Write a quick review about PinkPath safety, drivers, or booking..."
            className="min-w-0 flex-1 rounded-sm border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#ffb7c5]"
          />
          <button
            type="submit"
            disabled={submittingFeedback}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-sm bg-[#ffb7c5] px-4 py-2 text-xs font-medium text-slate-900 transition hover:bg-[#ffa0b3] disabled:opacity-60"
          >
            {submittingFeedback && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Post Review
          </button>
        </form>
      </section>

      {/* Cancel Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={`Cancel Ride ${cancelTarget?.rideCode || ''}`}
        subtitle="Provide a brief reason for cancelling this ride."
        size="sm"
      >
        <form onSubmit={handleConfirmCancel} className="space-y-4">
          <textarea
            required
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g. Change of plans"
            className="w-full rounded-sm border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              className="rounded-sm border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Keep ride
            </button>
            <button
              type="submit"
              disabled={cancelling}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#ffb7c5] px-3.5 py-1.5 text-xs font-medium text-slate-900 hover:bg-[#ffa0b3] disabled:opacity-60"
            >
              {cancelling && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Confirm cancel
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
