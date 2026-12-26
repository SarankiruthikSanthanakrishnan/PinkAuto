import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Car,
  FileCheck2,
  Loader2,
  MapPin,
  Plus,
  Power,
  ScanFace,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtimeEvent } from '../context/RealtimeContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { AuthFileButton } from '../components/AuthFilePreview.jsx';
import { Modal } from '../components/Modal.jsx';
import { RideMap } from '../components/RideMap.jsx';
import { PinkInput } from '../components/PinkInput.jsx';
import { PinkDatePicker } from '../components/PinkDatePicker.jsx';
import { DriverSettlementsPanel } from '../components/DriverSettlementsPanel.jsx';
import { parseInteger } from '../lib/parsers.js';
import driverIconUrl from '../assets/pinkpath-driver-icon.jpg';
import { apiRequest, formatApiError } from '../lib/api.js';
import { cn, formatCurrency, formatDateTime, formatRiderSummary } from '../lib/utils.js';

const VALID_DRIVER_TABS = new Set(['available', 'my-rides', 'vehicles', 'settlements', 'profile']);

export function DriverDashboard() {
  const { refreshMe } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'available';
  const activeTab = VALID_DRIVER_TABS.has(rawTab) ? rawTab : 'available';

  const setActiveTab = useCallback(
    (tabId) => {
      setSearchParams({ tab: tabId });
    },
    [setSearchParams]
  );

  const [driver, setDriver] = useState(null);
  const [vehicles, setVehicles] = useState([]);
  const [readiness, setReadiness] = useState({
    faceVerified: false,
    driverApproved: false,
    hasApprovedRc: false,
    canGoOnline: false,
  });

  const [availableRides, setAvailableRides] = useState([]);
  const [myRides, setMyRides] = useState([]);

  const [loading, setLoading] = useState(true);
  const [previewRide, setPreviewRide] = useState(null);
  const [togglingOnline, setTogglingOnline] = useState(false);
  const [acceptingId, setAcceptingId] = useState(null);
  const [gpsTracking, setGpsTracking] = useState(false);
  const lastSentLocRef = useRef(0);

  // License Profile Form
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseExpiry, setLicenseExpiry] = useState('');
  const [licenseFile, setLicenseFile] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Vehicle Add Modal
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [vForm, setVForm] = useState({
    vehicleType: 'auto',
    registrationNumber: '',
    make: '',
    model: '',
    year: String(new Date().getFullYear()),
    color: 'Pink',
    rcNumber: '',
    rcExpiry: '',
    insuranceNumber: '',
    insuranceExpiry: '',
    isPrimary: true,
  });
  const [rcFile, setRcFile] = useState(null);
  const [vehiclePhoto, setVehiclePhoto] = useState(null);
  const [savingVehicle, setSavingVehicle] = useState(false);

  const loadProfile = useCallback(async () => {
    const data = await apiRequest('/drivers/me/profile');
    setDriver(data.driver);
    setVehicles(data.vehicles || []);
    setReadiness(data.readiness);
    setLicenseNumber(data.driver?.licenseNumber || '');
    setLicenseExpiry(data.driver?.licenseExpiry || '');
    return data;
  }, []);

  const loadRides = useCallback(async (canSeeAvailable) => {
    const myData = await apiRequest('/drivers/me/rides?limit=50');
    setMyRides(myData.rides || []);

    if (canSeeAvailable) {
      const availData = await apiRequest('/drivers/me/rides/available');
      setAvailableRides(availData.rides || []);
    } else {
      setAvailableRides([]);
    }
  }, []);

  const refreshAll = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const prof = await loadProfile();
      await loadRides(prof.readiness.canGoOnline);
    } catch (err) {
      if (!silent) toast.error(formatApiError(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [loadProfile, loadRides]);

  useEffect(() => {
    const timer = setTimeout(() => {
      refreshAll();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshAll]);

  useRealtimeEvent(
    [
      'ride:created',
      'ride:updated',
      'driver:updated',
      'vehicle:updated',
      'face:updated',
      'settlement:updated',
    ],
    () => {
      refreshAll({ silent: true });
      refreshMe();
    }
  );

  // Continuously track & push driver live GPS when Online
  useEffect(() => {
    if (!driver?.isOnline || !navigator.geolocation) {
      return undefined;
    }

    const pushLocation = (pos, force = false) => {
      const now = Date.now();
      if (!force && now - lastSentLocRef.current < 4000) return;
      lastSentLocRef.current = now;

      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));

      setGpsTracking(true);
      apiRequest('/drivers/me/location', {
        method: 'PATCH',
        body: { lat, lng },
      }).catch(() => {});
    };

    // Push immediate initial GPS fix as soon as driver is online
    navigator.geolocation.getCurrentPosition(
      (pos) => pushLocation(pos, true),
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );

    const watchId = navigator.geolocation.watchPosition(
      (pos) => pushLocation(pos, false),
      () => {
        setGpsTracking(false);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
      setGpsTracking(false);
    };
  }, [driver?.isOnline]);

  const handleToggleOnline = async () => {
    if (!driver) return;
    setTogglingOnline(true);
    try {
      const nextState = !driver.isOnline;
      let coords = {};
      if (nextState && navigator.geolocation) {
        await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              coords = {
                currentLat: Number(pos.coords.latitude.toFixed(6)),
                currentLng: Number(pos.coords.longitude.toFixed(6)),
              };
              resolve();
            },
            () => resolve(),
            { timeout: 3000 }
          );
        });
      }

      const res = await apiRequest('/drivers/me/availability', {
        method: 'PATCH',
        body: { isOnline: nextState, ...coords },
      });
      setDriver(res.driver);
      toast.success(res.message);
      if (nextState) {
        await loadRides(true);
      }
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setTogglingOnline(false);
    }
  };

  const handleAcceptRide = async (rideId) => {
    setAcceptingId(rideId);
    try {
      const res = await apiRequest(`/rides/${rideId}/accept`, {
        method: 'POST',
        body: {},
      });
      toast.success(`Accepted ride ${res.ride.rideCode}`);
      await loadRides(readiness.canGoOnline);
      setActiveTab('my-rides');
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setAcceptingId(null);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const formData = new FormData();
      if (licenseNumber.trim()) formData.append('licenseNumber', licenseNumber.trim());
      if (licenseExpiry) formData.append('licenseExpiry', licenseExpiry);
      if (licenseFile) formData.append('licenseDocument', licenseFile);

      const res = await apiRequest('/drivers/me/profile', {
        method: 'PUT',
        body: formData,
      });
      toast.success(res.message);
      setLicenseFile(null);
      await loadProfile();
      await refreshMe();
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddVehicle = async (e) => {
    e.preventDefault();
    if (!rcFile) {
      toast.error('RC document file (PDF or image) is required.');
      return;
    }
    setSavingVehicle(true);
    try {
      const formData = new FormData();
      Object.entries(vForm).forEach(([k, val]) => {
        if (val !== '' && val !== null && val !== undefined) {
          const outVal = k === 'year' ? String(parseInteger(val, new Date().getFullYear())) : String(val);
          formData.append(k, outVal);
        }
      });
      formData.append('rcDocument', rcFile);
      if (vehiclePhoto) formData.append('vehiclePhoto', vehiclePhoto);

      const res = await apiRequest('/drivers/me/vehicles', {
        method: 'POST',
        body: formData,
      });
      toast.success(res.message);
      setVehicleModalOpen(false);
      setRcFile(null);
      setVehiclePhoto(null);
      setVForm({
        vehicleType: 'auto',
        registrationNumber: '',
        make: '',
        model: '',
        year: String(new Date().getFullYear()),
        color: 'Pink',
        rcNumber: '',
        rcExpiry: '',
        insuranceNumber: '',
        insuranceExpiry: '',
        isPrimary: true,
      });
      await loadProfile();
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setSavingVehicle(false);
    }
  };

  if (loading && !driver) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-rose-600" />
      </div>
    );
  }

  return (
    <div className="w-full px-4 pb-20 pt-5 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src={driverIconUrl}
            alt="PinkPath Driver"
            className="h-10 w-10 shrink-0 rounded-full border border-rose-200 bg-white object-cover"
          />
          <div>
            <h1 className="text-lg font-semibold text-slate-900 sm:text-xl">Driver Console</h1>
            <p className="text-xs text-slate-500">
              Manage license & RC approval, go online, and accept Pink Auto rides.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {driver?.isOnline && gpsTracking && (
            <span className="hidden items-center gap-1.5 rounded-sm border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              GPS Live
            </span>
          )}
          <button
            type="button"
            onClick={handleToggleOnline}
            disabled={!readiness.canGoOnline || togglingOnline}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-sm px-3.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
              driver?.isOnline
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-slate-900 text-white hover:bg-slate-700'
            )}
          >
            {togglingOnline ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Power className="h-3.5 w-3.5" />
            )}
            {driver?.isOnline ? 'Online' : 'Go Online'}
          </button>
        </div>
      </div>

      {/* 3-Step Readiness Checklist */}
      <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div
          className={cn(
            'flex items-center justify-between rounded-sm p-4 ring-1',
            readiness.faceVerified
              ? 'bg-emerald-50/60 ring-emerald-200'
              : 'bg-amber-50/60 ring-amber-200'
          )}
        >
          <div className="flex items-center gap-3">
            <ScanFace className="h-5 w-5 text-slate-700" />
            <div>
              <p className="text-xs font-bold text-slate-900">1. Female Face Auth</p>
              <p className="text-[11px] text-slate-600">
                {readiness.faceVerified ? 'Verified' : 'Required to drive'}
              </p>
            </div>
          </div>
          {readiness.faceVerified ? (
            <StatusBadge status="verified" />
          ) : (
            <Link
              to="/verify-face"
              className="rounded-sm bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
            >
              Verify
            </Link>
          )}
        </div>

        <div
          className={cn(
            'flex items-center justify-between rounded-sm p-4 ring-1',
            readiness.driverApproved
              ? 'bg-emerald-50/60 ring-emerald-200'
              : 'bg-amber-50/60 ring-amber-200'
          )}
        >
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-slate-700" />
            <div>
              <p className="text-xs font-bold text-slate-900">2. License Approval</p>
              <p className="text-[11px] text-slate-600">
                {driver?.licenseNumber ? driver.licenseNumber : 'Upload license doc'}
              </p>
            </div>
          </div>
          <StatusBadge status={driver?.verificationStatus} />
        </div>

        <div
          className={cn(
            'flex items-center justify-between rounded-sm p-4 ring-1',
            readiness.hasApprovedRc
              ? 'bg-emerald-50/60 ring-emerald-200'
              : 'bg-amber-50/60 ring-amber-200'
          )}
        >
          <div className="flex items-center gap-3">
            <FileCheck2 className="h-5 w-5 text-slate-700" />
            <div>
              <p className="text-xs font-bold text-slate-900">3. Vehicle RC Approval</p>
              <p className="text-[11px] text-slate-600">
                {vehicles.length} vehicle(s) uploaded
              </p>
            </div>
          </div>
          <StatusBadge status={readiness.hasApprovedRc ? 'approved' : 'pending'} />
        </div>
      </div>

      {/* Tab Content */}
      <div className="mt-6">
        {activeTab === 'available' && (
          <div className="rounded-sm bg-white p-6 shadow-xs ring-1 ring-slate-200">
            <h2 className="text-lg font-bold text-slate-900">Available Ride Requests</h2>
            {!readiness.canGoOnline ? (
              <p className="mt-4 rounded-sm bg-amber-50 p-4 text-sm text-amber-800 ring-1 ring-amber-200">
                Complete face authentication, driver license approval, and vehicle RC verification
                to view and accept rides.
              </p>
            ) : availableRides.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No open ride requests right now matching your approved vehicle type.
              </div>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {availableRides.map((ride) => (
                  <div
                    key={ride.id}
                    className="rounded-sm border border-slate-200 p-4 transition hover:border-rose-300"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold text-slate-600">
                          {ride.rideCode}
                        </span>
                        <span className="ml-2 rounded-sm bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-700">
                          {ride.vehicleType}
                        </span>
                      </div>
                      <p className="text-base font-semibold text-emerald-700">
                        {formatCurrency(ride.estimatedFare)}
                      </p>
                    </div>
                    <div className="mt-2.5 flex items-start gap-2 text-sm font-semibold text-slate-900">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      <span>
                        {ride.pickupAddress} → {ride.dropoffAddress}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Passenger: {ride.passengerName} • {formatRiderSummary(ride.coPassengerCount)} •{' '}
                      {ride.distanceKm} km • {ride.paymentMethod.toUpperCase()}
                    </p>
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewRide(ride)}
                        className="rounded-sm border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                      >
                        Route Map
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAcceptRide(ride.id)}
                        disabled={acceptingId === ride.id || !driver?.isOnline}
                        className="flex flex-1 items-center justify-center gap-2 rounded-sm bg-[#ffb7c5] py-2 text-xs font-semibold text-slate-900 transition hover:bg-[#ffa0b3] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {acceptingId === ride.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {driver?.isOnline ? 'Accept Ride' : 'Go Online to Accept'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'my-rides' && (
          <div className="rounded-sm bg-white p-6 shadow-xs ring-1 ring-slate-200">
            <h2 className="text-lg font-bold text-slate-900">Assigned & Past Rides</h2>
            {myRides.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500">
                You have not accepted any rides yet.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {myRides.map((ride) => (
                  <div
                    key={ride.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-sm border border-slate-200 p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-700">
                          {ride.rideCode}
                        </span>
                        <StatusBadge status={ride.status} />
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {ride.pickupAddress} → {ride.dropoffAddress}
                      </p>
                      <p className="text-xs text-slate-500">
                        Passenger: {ride.passengerName} ({ride.passengerPhone}) •{' '}
                        {formatRiderSummary(ride.coPassengerCount)} • {formatDateTime(ride.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-base font-semibold text-slate-900">
                        {formatCurrency(ride.finalFare || ride.estimatedFare)}
                      </span>
                      <Link
                        to={`/rides/${ride.id}`}
                        className="rounded-sm bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                      >
                        Manage Ride
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'vehicles' && (
          <div className="rounded-sm bg-white p-6 shadow-xs ring-1 ring-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Registered Pink Autos & RC</h2>
                <p className="text-xs text-slate-500">
                  Add your auto-rickshaw details and RC document for admin verification.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVehicleModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-sm bg-[#ffb7c5] px-4 py-2 text-xs font-bold text-slate-900 shadow-sm hover:bg-[#ffa0b3]"
              >
                <Plus className="h-4 w-4" />
                Add Vehicle & RC
              </button>
            </div>

            {vehicles.length === 0 ? (
              <div className="py-12 text-center">
                <Car className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-700">No vehicles added yet</p>
                <p className="text-xs text-slate-500">
                  Upload your vehicle details and RC document to get verified.
                </p>
              </div>
            ) : (
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {vehicles.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-sm border border-slate-200 bg-slate-50/50 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {v.registrationNumber}
                          </span>
                          <span className="rounded-sm bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600 ring-1 ring-slate-200">
                            {v.vehicleType}
                          </span>
                          {v.isPrimary && (
                            <span className="rounded-sm bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              Primary
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          {v.color} {v.make} {v.model} ({v.year})
                        </p>
                      </div>
                      <StatusBadge status={v.rcVerificationStatus} />
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-slate-600">
                      <p>
                        RC Number: <span className="font-mono font-semibold">{v.rcNumber}</span>{' '}
                        {v.rcExpiry && `• Exp: ${v.rcExpiry}`}
                      </p>
                      {v.insuranceNumber && (
                        <p>
                          Insurance: <span className="font-semibold">{v.insuranceNumber}</span>{' '}
                          {v.insuranceExpiry && `• Exp: ${v.insuranceExpiry}`}
                        </p>
                      )}
                      {v.rejectionReason && (
                        <p className="rounded-sm bg-rose-50 px-2.5 py-1.5 font-medium text-rose-700 ring-1 ring-rose-200">
                          Rejected: {v.rejectionReason}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <AuthFileButton path={v.rcDocumentPath} label="View RC Document" />
                      {v.vehiclePhotoPath && (
                        <AuthFileButton path={v.vehiclePhotoPath} label="View Vehicle Photo" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="max-w-xl rounded-sm bg-white p-6 shadow-xs ring-1 ring-slate-200">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Driving License Details</h2>
                <p className="text-xs text-slate-500">
                  Updating your license re-queues your driver account for verification.
                </p>
              </div>
              <StatusBadge status={driver?.verificationStatus} />
            </div>

            {driver?.rejectionReason && (
              <p className="mt-3 rounded-sm bg-rose-50 p-3 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
                Rejection Reason: {driver.rejectionReason}
              </p>
            )}

            <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  License Number
                </label>
                <input
                  type="text"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  placeholder="e.g. TN01 20220012345"
                  className="w-full rounded-sm border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
                />
              </div>

              <PinkDatePicker
                label="License Expiry Date"
                value={licenseExpiry}
                onChange={setLicenseExpiry}
              />

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Driving License Document (JPG, PNG, WEBP, PDF)
                </label>
                <label className="flex cursor-pointer items-center gap-3 rounded-sm border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600 transition hover:border-rose-300 hover:bg-rose-50/40">
                  <Upload className="h-4 w-4 text-rose-600" />
                  <span>{licenseFile ? licenseFile.name : 'Choose license scan or PDF'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => setLicenseFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
                {driver?.licenseDocumentPath && (
                  <div className="mt-2">
                    <AuthFileButton
                      path={driver.licenseDocumentPath}
                      label="Current License Document"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-sm bg-[#ffb7c5] px-5 py-2.5 text-sm font-semibold text-slate-900 shadow-sm hover:bg-[#ffa0b3] disabled:opacity-60"
              >
                {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
                Save & Submit for Verification
              </button>
            </form>
          </div>
        )}

        {activeTab === 'settlements' && <DriverSettlementsPanel />}
      </div>

      {/* Route Preview Modal (Shortest: Driver -> Pickup, then Pickup -> Drop) */}
      <Modal
        open={Boolean(previewRide)}
        onClose={() => setPreviewRide(null)}
        title={`Route Preview · ${previewRide?.rideCode || ''}`}
        subtitle="1. Green: shortest route from your current location to pickup. 2. Rose: pickup to drop."
        size="lg"
      >
        {previewRide && (
          <div className="space-y-4">
            <RideMap
              pickup={{
                address: previewRide.pickupAddress,
                lat: previewRide.pickupLat,
                lng: previewRide.pickupLng,
              }}
              dropoff={{
                address: previewRide.dropoffAddress,
                lat: previewRide.dropoffLat,
                lng: previewRide.dropoffLng,
              }}
              driverOrigin={
                driver?.currentLat !== null && driver?.currentLng !== null
                  ? { lat: driver.currentLat, lng: driver.currentLng }
                  : null
              }
              showDriverToPickupFirst
              drivers={
                driver?.currentLat !== null && driver?.currentLng !== null
                  ? [
                      {
                        driverId: driver.id,
                        fullName: 'Your Location',
                        lat: driver.currentLat,
                        lng: driver.currentLng,
                      },
                    ]
                  : []
              }
              heightClass="h-80"
            />
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                <span className="font-semibold text-slate-900">{previewRide.passengerName}</span> ·{' '}
                {formatCurrency(previewRide.estimatedFare)}
              </div>
              <button
                type="button"
                disabled={acceptingId === previewRide.id || !driver?.isOnline}
                onClick={async () => {
                  const id = previewRide.id;
                  setPreviewRide(null);
                  await handleAcceptRide(id);
                }}
                className="rounded-sm bg-[#ffb7c5] px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-[#ffa0b3] disabled:opacity-50"
              >
                {driver?.isOnline ? 'Accept Ride' : 'Go Online to Accept'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Add Vehicle Modal */}
      <Modal
        open={vehicleModalOpen}
        onClose={() => setVehicleModalOpen(false)}
        title="Add Vehicle & RC Document"
        subtitle="Upload accurate vehicle details and a clear RC scan or PDF."
        size="lg"
      >
        <form onSubmit={handleAddVehicle} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Service Type
              </label>
              <div className="flex items-center gap-2 rounded-sm border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">
                <Car className="h-4 w-4" />
                Pink Auto (Only)
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Registration Number *
              </label>
              <input
                type="text"
                required
                value={vForm.registrationNumber}
                onChange={(e) => setVForm({ ...vForm, registrationNumber: e.target.value })}
                placeholder="TN01AB1234"
                className="w-full rounded-sm border border-slate-200 px-3 py-2 text-sm uppercase outline-none focus:border-rose-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Make *</label>
              <input
                type="text"
                required
                value={vForm.make}
                onChange={(e) => setVForm({ ...vForm, make: e.target.value })}
                placeholder="Bajaj"
                className="w-full rounded-sm border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Model *</label>
              <input
                type="text"
                required
                value={vForm.model}
                onChange={(e) => setVForm({ ...vForm, model: e.target.value })}
                placeholder="RE Compact"
                className="w-full rounded-sm border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-400"
              />
            </div>
            <PinkInput
              label="Year"
              numericMode="integer"
              required
              maxLength={4}
              placeholder="2024"
              value={vForm.year}
              onChange={(e) => setVForm({ ...vForm, year: e.target.value })}
            />
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Color *</label>
              <input
                type="text"
                required
                value={vForm.color}
                onChange={(e) => setVForm({ ...vForm, color: e.target.value })}
                placeholder="Pink"
                className="w-full rounded-sm border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">RC Number *</label>
              <input
                type="text"
                required
                value={vForm.rcNumber}
                onChange={(e) => setVForm({ ...vForm, rcNumber: e.target.value })}
                placeholder="RC99887766"
                className="w-full rounded-sm border border-slate-200 px-3 py-2 text-sm uppercase outline-none focus:border-rose-400"
              />
            </div>
            <PinkDatePicker
              label="RC Expiry"
              value={vForm.rcExpiry}
              onChange={(iso) => setVForm({ ...vForm, rcExpiry: iso })}
            />
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Insurance Number
              </label>
              <input
                type="text"
                value={vForm.insuranceNumber}
                onChange={(e) => setVForm({ ...vForm, insuranceNumber: e.target.value })}
                placeholder="Optional"
                className="w-full rounded-sm border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-400"
              />
            </div>
            <PinkDatePicker
              label="Insurance Expiry"
              value={vForm.insuranceExpiry}
              onChange={(iso) => setVForm({ ...vForm, insuranceExpiry: iso })}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-sm border border-dashed border-rose-300 bg-rose-50/40 p-4 text-center text-xs font-medium text-slate-700 hover:bg-rose-50">
              <Upload className="mb-1 h-5 w-5 text-rose-600" />
              <span className="font-bold">RC Document * (Image/PDF)</span>
              <span className="mt-0.5 text-[11px] text-slate-500">
                {rcFile ? rcFile.name : 'Click to upload'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => setRcFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-sm border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs font-medium text-slate-700 hover:bg-slate-100">
              <Upload className="mb-1 h-5 w-5 text-slate-500" />
              <span className="font-bold">Vehicle Photo (Optional)</span>
              <span className="mt-0.5 text-[11px] text-slate-500">
                {vehiclePhoto ? vehiclePhoto.name : 'Click to upload image'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setVehiclePhoto(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setVehicleModalOpen(false)}
              className="rounded-sm bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingVehicle}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#ffb7c5] px-5 py-2 text-xs font-bold text-slate-900 hover:bg-[#ffa0b3] disabled:opacity-60"
            >
              {savingVehicle && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Upload Vehicle & RC
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
