import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Search,
  ShieldAlert,
  Tag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtimeEvent } from '../context/RealtimeContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { AuthFileButton } from '../components/AuthFilePreview.jsx';
import { Modal } from '../components/Modal.jsx';
import { RideMap } from '../components/RideMap.jsx';
import { PinkInput } from '../components/PinkInput.jsx';
import { PinkDatePicker } from '../components/PinkDatePicker.jsx';
import { AdminSettlementsPanel } from '../components/AdminSettlementsPanel.jsx';
import { AdminFeedbackPanel } from '../components/AdminFeedbackPanel.jsx';
import { AdminZonesPanel } from '../components/AdminZonesPanel.jsx';
import {
  parseDecimal,
  parseOptionalDecimal,
  parseOptionalInteger,
} from '../lib/parsers.js';
import { apiRequest, formatApiError } from '../lib/api.js';
import { cn, formatCurrency, formatDateTime, formatOfferBadge } from '../lib/utils.js';

function createInitialOfferForm() {
  const start = new Date();
  const end = new Date(start.getTime() + 7 * 86400000);
  return {
    code: '',
    title: '',
    festivalName: '',
    description: '',
    discountType: 'percentage',
    discountValue: '20',
    maxDiscount: '50',
    minRideFare: '50',
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
    usageLimit: '',
    isActive: true,
  };
}

const VALID_TABS = new Set([
  'overview',
  'fare-offers',
  'zones',
  'sos',
  'face',
  'drivers',
  'users',
  'rides',
  'settlements',
  'feedback',
  'logs',
  'create-admin',
]);

export function AdminDashboard() {
  const { profile } = useAuth();
  const isSuperAdmin = Boolean(profile?.isSuperAdmin);
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'overview';
  const activeTab =
    VALID_TABS.has(rawTab) && (rawTab !== 'create-admin' || isSuperAdmin) ? rawTab : 'overview';

  const setActiveTab = useCallback(
    (tabId) => {
      setSearchParams({ tab: tabId });
    },
    [setSearchParams]
  );

  const [loading, setLoading] = useState(false);

  const [stats, setStats] = useState(null);
  const [liveDrivers, setLiveDrivers] = useState([]);
  const [faceQueue, setFaceQueue] = useState([]);
  const [faceStatusFilter, setFaceStatusFilter] = useState('');
  const [drivers, setDrivers] = useState([]);
  const [driverStatusFilter, setDriverStatusFilter] = useState('');
  const [usersList, setUsersList] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [userTypeFilter, setUserTypeFilter] = useState('');
  const [rides, setRides] = useState([]);
  const [rideStatusFilter, setRideStatusFilter] = useState('');
  const [sosAlerts, setSosAlerts] = useState([]);
  const [sosStatusFilter, setSosStatusFilter] = useState('');
  const [auditLogs, setAuditLogs] = useState([]);

  // Fare & Festival Offers state (Admin only)
  const [fareForm, setFareForm] = useState({
    baseFare: '30',
    perKmFare: '15',
    minFare: '40',
    coPassengerFee: '0',
  });
  const [offers, setOffers] = useState([]);
  const [offerForm, setOfferForm] = useState(createInitialOfferForm);

  // Reject reason modal (reusable for face, driver, rc)
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [acting, setActing] = useState(false);

  // Admin override ride modal
  const [rideModal, setRideModal] = useState(null);
  const [rideOverride, setRideOverride] = useState({
    status: 'cancelled',
    finalFare: '',
    paymentStatus: 'pending',
    reason: '',
  });

  // Create Admin form
  const [adminForm, setAdminForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    department: 'Operations',
    designation: 'Admin',
    isSuperAdmin: false,
  });

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      if (activeTab === 'overview') {
        const [dashRes, onlineRes] = await Promise.all([
          apiRequest('/admin/dashboard'),
          apiRequest('/drivers/online'),
        ]);
        setStats(dashRes.stats);
        setLiveDrivers(onlineRes.drivers || []);
      } else if (activeTab === 'face') {
        const qs = faceStatusFilter ? `?status=${faceStatusFilter}&limit=50` : '?limit=50';
        const res = await apiRequest(`/admin/face-verifications${qs}`);
        setFaceQueue(res.faceVerifications || []);
      } else if (activeTab === 'drivers') {
        const qs = driverStatusFilter
          ? `?verificationStatus=${driverStatusFilter}&limit=50`
          : '?limit=50';
        const res = await apiRequest(`/admin/drivers${qs}`);
        setDrivers(res.drivers || []);
      } else if (activeTab === 'users') {
        const params = new URLSearchParams({ limit: '50' });
        if (userTypeFilter) params.set('userType', userTypeFilter);
        if (userSearch.trim()) params.set('search', userSearch.trim());
        const res = await apiRequest(`/admin/users?${params.toString()}`);
        setUsersList(res.users || []);
      } else if (activeTab === 'rides') {
        const qs = rideStatusFilter ? `?status=${rideStatusFilter}&limit=50` : '?limit=50';
        const res = await apiRequest(`/admin/rides${qs}`);
        setRides(res.rides || []);
      } else if (activeTab === 'sos') {
        const qs = sosStatusFilter ? `?status=${sosStatusFilter}&limit=50` : '?limit=50';
        const res = await apiRequest(`/admin/sos${qs}`);
        setSosAlerts(res.sosAlerts || []);
      } else if (activeTab === 'fare-offers') {
        const [fareRes, offersRes] = await Promise.all([
          apiRequest('/admin/fare'),
          apiRequest('/admin/offers'),
        ]);
        const nextFare = fareRes.fare;
        if (nextFare) {
          setFareForm((prev) => ({
            ...prev,
            baseFare: String(nextFare.baseFare),
            perKmFare: String(nextFare.perKmFare),
            minFare: String(nextFare.minFare),
            coPassengerFee: String(nextFare.coPassengerFee || 0),
          }));
        }
        setOffers(offersRes.offers || []);
      } else if (activeTab === 'logs') {
        const res = await apiRequest('/admin/audit-logs?limit=50');
        setAuditLogs(res.auditLogs || []);
      }
    } catch (err) {
      if (!silent) toast.error(formatApiError(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [activeTab, faceStatusFilter, driverStatusFilter, userTypeFilter, userSearch, rideStatusFilter, sosStatusFilter, setFareForm]);

  useEffect(() => {
    if (activeTab === 'create-admin') return undefined;
    const timer = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [activeTab, loadData]);

  // Instant realtime updates without full-page spinner flashes
  useRealtimeEvent(
    [
      'ride:created',
      'ride:updated',
      'sos:created',
      'sos:updated',
      'driver:updated',
      'driver:location',
      'vehicle:updated',
      'face:updated',
      'pricing:updated',
      'settlement:updated',
      'user:updated',
    ],
    () => {
      if (activeTab !== 'create-admin') {
        loadData({ silent: true });
      }
    }
  );

  const handleApproveFace = async (id) => {
    setActing(true);
    try {
      await apiRequest(`/admin/face-verifications/${id}/review`, {
        method: 'PATCH',
        body: { status: 'approved', detectedGender: 'female' },
      });
      toast.success('Face verification approved.');
      await loadData({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setActing(false);
    }
  };

  const handleApproveDriver = async (driverId) => {
    setActing(true);
    try {
      await apiRequest(`/admin/drivers/${driverId}/verify`, {
        method: 'PATCH',
        body: { status: 'approved' },
      });
      toast.success('Driver approved successfully.');
      await loadData({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setActing(false);
    }
  };

  const handleApproveVehicle = async (vehicleId) => {
    setActing(true);
    try {
      await apiRequest(`/admin/vehicles/${vehicleId}/verify`, {
        method: 'PATCH',
        body: { status: 'approved' },
      });
      toast.success('Vehicle RC approved successfully.');
      await loadData({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setActing(false);
    }
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectModal) return;
    setActing(true);
    try {
      const { type, id } = rejectModal;
      const endpoint =
        type === 'face'
          ? `/admin/face-verifications/${id}/review`
          : type === 'driver'
          ? `/admin/drivers/${id}/verify`
          : `/admin/vehicles/${id}/verify`;

      await apiRequest(endpoint, {
        method: 'PATCH',
        body: { status: 'rejected', rejectionReason: rejectReason.trim() },
      });

      toast.success(`${type.toUpperCase()} verification rejected.`);
      setRejectModal(null);
      setRejectReason('');
      await loadData({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setActing(false);
    }
  };

  const handleSaveFare = async (e) => {
    e.preventDefault();
    setActing(true);
    try {
      const res = await apiRequest('/admin/fare', {
        method: 'PUT',
        body: {
          baseFare: parseDecimal(fareForm.baseFare),
          perKmFare: parseDecimal(fareForm.perKmFare),
          minFare: parseDecimal(fareForm.minFare),
          coPassengerFee: parseDecimal(fareForm.coPassengerFee),
        },
      });
      toast.success(res.message);
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setActing(false);
    }
  };

  const handleCreateOffer = async (e) => {
    e.preventDefault();
    setActing(true);
    try {
      const res = await apiRequest('/admin/offers', {
        method: 'POST',
        body: {
          code: offerForm.code.trim().toUpperCase(),
          title: offerForm.title.trim(),
          festivalName: offerForm.festivalName.trim(),
          description: offerForm.description.trim() || undefined,
          discountType: offerForm.discountType,
          discountValue: parseDecimal(offerForm.discountValue),
          maxDiscount: parseOptionalDecimal(offerForm.maxDiscount),
          minRideFare: parseDecimal(offerForm.minRideFare),
          startDate: `${offerForm.startDate}T00:00:00.000Z`,
          endDate: `${offerForm.endDate}T23:59:59.000Z`,
          usageLimit: parseOptionalInteger(offerForm.usageLimit),
          isActive: offerForm.isActive,
        },
      });
      toast.success(res.message);
      setOfferForm((prev) => ({ ...prev, code: '', title: '', description: '' }));
      await loadData({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setActing(false);
    }
  };

  const handleToggleOffer = async (offer) => {
    setActing(true);
    try {
      await apiRequest(`/admin/offers/${offer.id}`, {
        method: 'PUT',
        body: { isActive: !offer.isActive },
      });
      toast.success(`Offer ${offer.code} ${offer.isActive ? 'disabled' : 'enabled'}.`);
      await loadData({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setActing(false);
    }
  };

  const handleDeleteOffer = async (offer) => {
    setActing(true);
    try {
      await apiRequest(`/admin/offers/${offer.id}`, { method: 'DELETE' });
      toast.success(`Offer ${offer.code} deleted.`);
      await loadData({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setActing(false);
    }
  };

  const handleSosAction = async (id, status) => {
    setActing(true);
    try {
      await apiRequest(`/admin/sos/${id}`, {
        method: 'PATCH',
        body: { status },
      });
      toast.success(`SOS alert marked as ${status}.`, { id: `sos-${id}-${status}` });
      await loadData({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setActing(false);
    }
  };

  const handleToggleUserActive = async (targetUser) => {
    setActing(true);
    try {
      await apiRequest(`/admin/users/${targetUser.id}/status`, {
        method: 'PATCH',
        body: { isActive: !targetUser.isActive },
      });
      toast.success(
        `User ${targetUser.fullName} ${targetUser.isActive ? 'deactivated' : 'activated'}.`
      );
      await loadData({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setActing(false);
    }
  };

  const handleOverrideRide = async (e) => {
    e.preventDefault();
    if (!rideModal) return;
    setActing(true);
    try {
      await apiRequest(`/admin/rides/${rideModal.id}/status`, {
        method: 'PATCH',
        body: {
          status: rideOverride.status,
          ...(parseOptionalDecimal(rideOverride.finalFare) !== null
            ? { finalFare: parseDecimal(rideOverride.finalFare) }
            : {}),
          paymentStatus: rideOverride.paymentStatus,
          reason: rideOverride.reason.trim() || undefined,
        },
      });
      toast.success(`Ride ${rideModal.rideCode} updated.`);
      setRideModal(null);
      await loadData({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setActing(false);
    }
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    setActing(true);
    try {
      await apiRequest('/admin/admins', {
        method: 'POST',
        body: adminForm,
      });
      toast.success(`Admin account created for ${adminForm.email}.`);
      setAdminForm({
        fullName: '',
        email: '',
        phone: '',
        password: '',
        department: 'Operations',
        designation: 'Admin',
        isSuperAdmin: false,
      });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="w-full px-4 pb-16 pt-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 sm:text-xl">Admin Panel</h1>
          <p className="text-xs text-slate-500">
            Verify face photos, driver licenses, vehicle RCs, rides, settlements, and SOS alerts.
          </p>
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-12 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-rose-600" />
          Loading data...
        </div>
      )}

      {/* Redesigned Zoho / Freshworks Admin Overview */}
      {!loading && activeTab === 'overview' && stats && (
        <div className="mt-4 space-y-4">
          {/* 6-Card Compact KPI Strip */}
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-sm border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Total Revenue</p>
              <p className="mt-1 text-xl font-semibold text-slate-900">
                {formatCurrency(stats.totalCompletedRevenue)}
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-700">
                Today: {formatCurrency(stats.todayRevenue || 0)}
              </p>
            </div>

            <div className="rounded-sm border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Active Rides</p>
              <p className="mt-1 text-xl font-semibold text-slate-900">
                {stats.activeRidesCount || 0}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {stats.todayRides || 0} today · {stats.totalRides || 0} total
              </p>
            </div>

            <div className="rounded-sm border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Drivers</p>
              <p className="mt-1 text-xl font-semibold text-slate-900">
                {stats.usersByType?.driver || 0}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-emerald-700">
                {stats.onlineDrivers || 0} online now
              </p>
            </div>

            <div className="rounded-sm border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-medium text-slate-500">Passengers</p>
              <p className="mt-1 text-xl font-semibold text-slate-900">
                {stats.usersByType?.passenger || 0}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Discounts: {formatCurrency(stats.totalDiscountsGiven || 0)}
              </p>
            </div>

            <div className="rounded-sm border border-amber-200 bg-amber-50/40 p-3.5">
              <p className="text-[11px] font-medium text-amber-800">Pending Reviews</p>
              <p className="mt-1 text-xl font-semibold text-amber-800">
                {(stats.pendingFaceVerifications || 0) +
                  (stats.pendingDrivers || 0) +
                  (stats.pendingRcVerifications || 0)}
              </p>
              <p className="mt-0.5 text-[11px] text-amber-700">
                {stats.pendingFaceVerifications || 0} Face · {stats.pendingRcVerifications || 0} RC
              </p>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('sos')}
              className={cn(
                'rounded-sm border p-3.5 text-left transition',
                stats.activeSosAlerts > 0
                  ? 'border-red-300 bg-red-50/70 hover:bg-red-50'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              )}
            >
              <p
                className={cn(
                  'text-[11px] font-medium',
                  stats.activeSosAlerts > 0 ? 'text-red-700' : 'text-slate-500'
                )}
              >
                Active SOS
              </p>
              <p
                className={cn(
                  'mt-1 text-xl font-semibold',
                  stats.activeSosAlerts > 0 ? 'text-red-600' : 'text-slate-900'
                )}
              >
                {stats.activeSosAlerts || 0}
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-red-700">Open SOS queue →</p>
            </button>
          </div>

          {/* Live Fleet Map + Action Queue */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="min-w-0 rounded-sm border border-slate-200 bg-white lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Live Online Fleet Map</h3>
                  <p className="text-[11px] text-slate-500">
                    Real-time GPS positions of approved Pink Auto drivers.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-sm border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  {liveDrivers.length} online
                </span>
              </div>
              <div className="p-3">
                <RideMap drivers={liveDrivers} heightClass="h-64 sm:h-72" />
                {liveDrivers.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {liveDrivers.map((d) => {
                      const hasGps = d.lat !== null && d.lng !== null && d.hasLocation !== false;
                      return (
                        <div
                          key={d.driverId}
                          className="inline-flex items-center gap-1.5 rounded-sm border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700"
                        >
                          <span
                            className={cn(
                              'h-1.5 w-1.5 rounded-full',
                              hasGps ? 'bg-emerald-500' : 'bg-amber-500'
                            )}
                          />
                          <span className="font-semibold text-slate-900">{d.fullName}</span>
                          {d.vehicle?.registrationNumber && (
                            <span className="font-mono text-slate-500">
                              {d.vehicle.registrationNumber}
                            </span>
                          )}
                          {!hasGps && (
                            <span className="text-[10px] font-medium text-amber-700">
                              · Awaiting GPS
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Needs Attention Action Queue */}
            <div className="min-w-0 rounded-sm border border-slate-200 bg-white lg:col-span-4">
              <div className="border-b border-slate-200 px-4 py-2.5">
                <h3 className="text-sm font-semibold text-slate-900">Action Queue</h3>
                <p className="text-[11px] text-slate-500">Jump straight to items needing review.</p>
              </div>
              <div className="divide-y divide-slate-100">
                {[
                  {
                    tab: 'sos',
                    label: 'Active SOS alerts',
                    count: stats.activeSosAlerts || 0,
                    tone: stats.activeSosAlerts > 0 ? 'text-red-700 bg-red-50 border-red-200' : '',
                  },
                  {
                    tab: 'face',
                    label: 'Pending face verifications',
                    count: stats.pendingFaceVerifications || 0,
                    tone:
                      stats.pendingFaceVerifications > 0
                        ? 'text-amber-700 bg-amber-50 border-amber-200'
                        : '',
                  },
                  {
                    tab: 'drivers',
                    label: 'Pending driver approvals',
                    count: stats.pendingDrivers || 0,
                    tone:
                      stats.pendingDrivers > 0
                        ? 'text-amber-700 bg-amber-50 border-amber-200'
                        : '',
                  },
                  {
                    tab: 'drivers',
                    label: 'Pending RC verifications',
                    count: stats.pendingRcVerifications || 0,
                    tone:
                      stats.pendingRcVerifications > 0
                        ? 'text-amber-700 bg-amber-50 border-amber-200'
                        : '',
                  },
                  {
                    tab: 'fare-offers',
                    label: 'Active festival offers',
                    count: stats.activeOffersCount || 0,
                    tone: 'text-rose-700 bg-rose-50 border-rose-200',
                  },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setActiveTab(item.tab)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-slate-50"
                  >
                    <span className="text-xs font-medium text-slate-700">{item.label}</span>
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'rounded-sm border px-2 py-0.5 text-[11px] font-semibold',
                          item.tone || 'border-slate-200 bg-slate-50 text-slate-600'
                        )}
                      >
                        {item.count}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Ride Breakdown + Recent Rides */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Ride Status Distribution */}
            <div className="min-w-0 rounded-sm border border-slate-200 bg-white p-4 lg:col-span-4">
              <h3 className="text-sm font-semibold text-slate-900">Ride Status Breakdown</h3>
              <div className="mt-3 space-y-2.5">
                {[
                  { key: 'requested', label: 'Requested', bar: 'bg-amber-500' },
                  { key: 'accepted', label: 'Accepted', bar: 'bg-sky-500' },
                  { key: 'arrived', label: 'Arrived', bar: 'bg-amber-600' },
                  { key: 'started', label: 'Started', bar: 'bg-indigo-600' },
                  { key: 'completed', label: 'Completed', bar: 'bg-emerald-600' },
                  { key: 'cancelled', label: 'Cancelled', bar: 'bg-rose-500' },
                ].map((row) => {
                  const count = stats.ridesByStatus?.[row.key] || 0;
                  const pct = stats.totalRides > 0 ? Math.round((count / stats.totalRides) * 100) : 0;
                  return (
                    <div key={row.key}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{row.label}</span>
                        <span className="text-slate-500">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-100">
                        <div className={cn('h-full rounded-sm', row.bar)} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-1.5 border-t border-slate-100 pt-3 text-center sm:gap-2">
                {['pending', 'approved', 'rejected'].map((st) => (
                  <div key={st} className="min-w-0 rounded-sm border border-slate-200 bg-slate-50 px-1 py-2">
                    <p className="text-sm font-semibold text-slate-900">
                      {stats.driversByVerificationStatus?.[st] || 0}
                    </p>
                    <p className="truncate text-[10px] capitalize text-slate-500">Drivers {st}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Rides Table */}
            <div className="min-w-0 rounded-sm border border-slate-200 bg-white lg:col-span-8">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
                <h3 className="text-sm font-semibold text-slate-900">Recent Rides</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('rides')}
                  className="text-xs font-medium text-rose-600 hover:text-rose-700"
                >
                  View all →
                </button>
              </div>
              {!stats.recentRides?.length ? (
                <p className="py-10 text-center text-xs text-slate-500">No rides booked yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-2">Ride</th>
                        <th className="px-4 py-2">Passenger / Route</th>
                        <th className="px-4 py-2">Fare</th>
                        <th className="px-4 py-2">Status</th>
                        <th className="px-4 py-2 text-right">Map</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stats.recentRides.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-4 py-2.5">
                            <p className="font-mono font-semibold text-slate-800">{r.rideCode}</p>
                            <p className="text-[10px] text-slate-400">
                              {formatDateTime(r.createdAt)}
                            </p>
                          </td>
                          <td className="max-w-xs px-4 py-2.5">
                            <p className="font-medium text-slate-900">{r.passengerName}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              {r.pickupAddress} → {r.dropoffAddress}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-slate-900">
                            {formatCurrency(r.finalFare || r.estimatedFare)}
                            {Number(r.discountAmount || 0) > 0 && (
                              <p className="text-[10px] font-normal text-emerald-700">
                                -{formatCurrency(r.discountAmount)}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5">
                            <StatusBadge status={r.status} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right">
                            <Link
                              to={`/rides/${r.id}`}
                              className="rounded-sm border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                            >
                              View
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Recent SOS Alerts Snapshot */}
          {stats.recentSosAlerts?.length > 0 && (
            <div className="rounded-sm border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <ShieldAlert className="h-4 w-4 text-red-600" />
                  Recent SOS Alerts
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('sos')}
                  className="text-xs font-medium text-red-600 hover:text-red-700"
                >
                  Manage SOS →
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {stats.recentSosAlerts.map((a) => (
                  <div
                    key={a.id}
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs',
                      a.status === 'active' && 'bg-red-50/50'
                    )}
                  >
                    <div>
                      <span className="font-semibold text-slate-800">SOS Alert</span>
                      <span className="mx-2 text-slate-300">|</span>
                      <span className="font-medium text-slate-900">
                        {a.userName} ({a.userPhone})
                      </span>
                      <span className="ml-2 text-slate-500">{a.message}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        status={
                          a.status === 'active'
                            ? 'cancelled'
                            : a.status === 'acknowledged'
                            ? 'pending'
                            : 'completed'
                        }
                        label={a.status}
                      />
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(a.createdAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Fare & Festival Offers Tab */}
      {!loading && activeTab === 'fare-offers' && (
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Fare Configuration */}
          <div className="min-w-0 lg:col-span-4">
            <form
              onSubmit={handleSaveFare}
              className="rounded-sm border border-slate-200 bg-white p-5"
            >
              <h2 className="text-sm font-semibold text-slate-900">Pink Auto Fare Settings</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Changes apply immediately to all new passenger ride bookings.
              </p>

              <div className="mt-4 space-y-3">
                <PinkInput
                  label="Base Fare"
                  numericMode="decimal"
                  prefix="₹"
                  required
                  value={fareForm.baseFare}
                  onChange={(e) => setFareForm({ ...fareForm, baseFare: e.target.value })}
                />
                <PinkInput
                  label="Per Km Fare"
                  numericMode="decimal"
                  prefix="₹"
                  required
                  value={fareForm.perKmFare}
                  onChange={(e) => setFareForm({ ...fareForm, perKmFare: e.target.value })}
                />
                <PinkInput
                  label="Minimum Fare"
                  numericMode="decimal"
                  prefix="₹"
                  required
                  value={fareForm.minFare}
                  onChange={(e) => setFareForm({ ...fareForm, minFare: e.target.value })}
                />
                <PinkInput
                  label="Extra Co-Passenger Fee (per rider)"
                  numericMode="decimal"
                  prefix="₹"
                  required
                  value={fareForm.coPassengerFee}
                  onChange={(e) => setFareForm({ ...fareForm, coPassengerFee: e.target.value })}
                />
              </div>

              <button
                type="submit"
                disabled={acting}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-sm bg-[#ffb7c5] py-2 text-xs font-semibold text-slate-900 hover:bg-[#ffa0b3] disabled:opacity-60"
              >
                {acting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Fare Settings
              </button>
            </form>
          </div>

          {/* Festival Offers Creation & List */}
          <div className="min-w-0 space-y-4 lg:col-span-8">
            <form
              onSubmit={handleCreateOffer}
              className="rounded-sm border border-slate-200 bg-white p-5"
            >
              <h2 className="text-sm font-semibold text-slate-900">
                Create Festival Offer / Discount (Admin Only)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Create promo codes for Pongal, Diwali, Women’s Day, or other special occasions.
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  placeholder="Code (e.g. PONGAL20)"
                  value={offerForm.code}
                  onChange={(e) =>
                    setOfferForm({ ...offerForm, code: e.target.value.toUpperCase() })
                  }
                  className="rounded-sm border border-slate-200 px-3 py-2 font-mono text-xs uppercase outline-none focus:border-rose-500"
                />
                <input
                  type="text"
                  required
                  placeholder="Festival name (e.g. Pongal)"
                  value={offerForm.festivalName}
                  onChange={(e) => setOfferForm({ ...offerForm, festivalName: e.target.value })}
                  className="rounded-sm border border-slate-200 px-3 py-2 text-xs outline-none focus:border-rose-500"
                />
                <input
                  type="text"
                  required
                  placeholder="Offer title"
                  value={offerForm.title}
                  onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value })}
                  className="rounded-sm border border-slate-200 px-3 py-2 text-xs outline-none focus:border-rose-500"
                />
                <select
                  value={offerForm.discountType}
                  onChange={(e) => setOfferForm({ ...offerForm, discountType: e.target.value })}
                  className="rounded-sm border border-slate-200 px-3 py-2 text-xs outline-none focus:border-rose-500"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="flat">Flat Amount (₹)</option>
                </select>
                <PinkInput
                  numericMode="decimal"
                  size="sm"
                  required
                  placeholder={offerForm.discountType === 'percentage' ? 'Discount %' : 'Discount ₹'}
                  value={offerForm.discountValue}
                  onChange={(e) => setOfferForm({ ...offerForm, discountValue: e.target.value })}
                />
                <PinkInput
                  numericMode="decimal"
                  size="sm"
                  placeholder="Max discount ₹ (optional)"
                  value={offerForm.maxDiscount}
                  onChange={(e) => setOfferForm({ ...offerForm, maxDiscount: e.target.value })}
                />
                <PinkInput
                  numericMode="decimal"
                  size="sm"
                  placeholder="Min ride fare ₹"
                  value={offerForm.minRideFare}
                  onChange={(e) => setOfferForm({ ...offerForm, minRideFare: e.target.value })}
                />
                <PinkDatePicker
                  size="sm"
                  required
                  placeholder="Start (dd/mm/yyyy)"
                  value={offerForm.startDate}
                  onChange={(iso) => setOfferForm({ ...offerForm, startDate: iso })}
                />
                <PinkDatePicker
                  size="sm"
                  required
                  placeholder="End (dd/mm/yyyy)"
                  value={offerForm.endDate}
                  onChange={(iso) => setOfferForm({ ...offerForm, endDate: iso })}
                />
                <PinkInput
                  numericMode="integer"
                  size="sm"
                  placeholder="Usage limit (optional)"
                  value={offerForm.usageLimit}
                  onChange={(e) => setOfferForm({ ...offerForm, usageLimit: e.target.value })}
                />
                <input
                  type="text"
                  placeholder="Short description (optional)"
                  value={offerForm.description}
                  onChange={(e) => setOfferForm({ ...offerForm, description: e.target.value })}
                  className="rounded-sm border border-slate-200 px-3 py-2 text-xs outline-none focus:border-rose-500 sm:col-span-2"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={offerForm.isActive}
                    onChange={(e) => setOfferForm({ ...offerForm, isActive: e.target.checked })}
                  />
                  Activate immediately
                </label>
                <button
                  type="submit"
                  disabled={acting}
                  className="inline-flex items-center gap-1.5 rounded-sm bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
                >
                  <Tag className="h-3.5 w-3.5" />
                  Create Offer
                </button>
              </div>
            </form>

            {/* Offers List */}
            <div className="rounded-sm border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Festival Offers ({offers.length})
                </h3>
              </div>
              {offers.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  No festival offers created yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-2.5">Code</th>
                        <th className="px-4 py-2.5">Festival / Title</th>
                        <th className="px-4 py-2.5">Discount</th>
                        <th className="px-4 py-2.5">Used</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {offers.map((offer) => (
                        <tr key={offer.id}>
                          <td className="px-4 py-2.5 font-mono font-semibold text-rose-700">
                            {offer.code}
                          </td>
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-slate-900">{offer.festivalName}</p>
                            <p className="text-[11px] text-slate-500">{offer.title}</p>
                          </td>
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-slate-800">{formatOfferBadge(offer)}</p>
                            <p className="text-[11px] text-slate-500">
                              Min {formatCurrency(offer.minRideFare)}
                            </p>
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            {offer.usedCount}
                            {offer.usageLimit ? ` / ${offer.usageLimit}` : ''}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge status={offer.isActive ? 'active' : 'inactive'} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right">
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                disabled={acting}
                                onClick={() => handleToggleOffer(offer)}
                                className="rounded-sm border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              >
                                {offer.isActive ? 'Disable' : 'Enable'}
                              </button>
                              <button
                                type="button"
                                disabled={acting}
                                onClick={() => handleDeleteOffer(offer)}
                                className="rounded-sm border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50"
                                title="Delete offer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SOS Alerts Tab */}
      {!loading && activeTab === 'sos' && (
        <div className="mt-6 rounded-sm bg-white p-6 shadow-xs ring-1 ring-slate-200">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <ShieldAlert className="h-5 w-5 text-red-600" />
              Emergency SOS Alerts
            </h2>
            <select
              value={sosStatusFilter}
              onChange={(e) => setSosStatusFilter(e.target.value)}
              className="rounded-sm border border-slate-200 px-3 py-1.5 text-xs font-semibold outline-none"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>

          {sosAlerts.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No SOS alerts right now.</p>
          ) : (
            <div className="space-y-3">
              {sosAlerts.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    'rounded-sm border p-4',
                    item.status === 'active'
                      ? 'border-red-300 bg-red-50/60'
                      : 'border-slate-200 bg-slate-50/60'
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          SOS Alert
                        </span>
                        <StatusBadge
                          status={item.status === 'active' ? 'cancelled' : item.status === 'acknowledged' ? 'pending' : 'completed'}
                          label={item.status}
                        />
                        {item.ride && (
                          <span className="rounded-sm bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700 ring-1 ring-slate-200">
                            {item.ride.rideCode}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm font-bold text-slate-900">
                        {item.user?.fullName} ({item.user?.phone}) •{' '}
                        <span className="capitalize text-slate-500">{item.user?.userType}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-700">{item.message}</p>
                      {item.address && (
                        <p className="mt-0.5 text-xs text-slate-500">{item.address}</p>
                      )}
                      <p className="mt-1 text-[11px] text-slate-400">
                        {formatDateTime(item.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {item.lat !== null && item.lng !== null && (
                        <a
                          href={`https://maps.google.com/?q=${item.lat},${item.lng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-sm bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50"
                        >
                          Open Map
                        </a>
                      )}
                      {item.status === 'active' && (
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => handleSosAction(item.id, 'acknowledged')}
                          className="rounded-sm bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                        >
                          Acknowledge
                        </button>
                      )}
                      {item.status !== 'resolved' && (
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => handleSosAction(item.id, 'resolved')}
                          className="rounded-sm bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Resolve
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Face Verifications Tab */}
      {!loading && activeTab === 'face' && (
        <div className="mt-6 rounded-sm bg-white p-6 shadow-xs ring-1 ring-slate-200">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900">Face Authentication Queue</h2>
            <select
              value={faceStatusFilter}
              onChange={(e) => setFaceStatusFilter(e.target.value)}
              className="rounded-sm border border-slate-200 px-3 py-1.5 text-xs font-semibold outline-none"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {faceQueue.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No face verification submissions found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-4 font-semibold">User</th>
                    <th className="py-2.5 pr-4 font-semibold">Provider</th>
                    <th className="py-2.5 pr-4 font-semibold">Detected</th>
                    <th className="py-2.5 pr-4 font-semibold">Status</th>
                    <th className="py-2.5 pr-4 font-semibold">Photo</th>
                    <th className="py-2.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {faceQueue.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-slate-900">{item.user?.fullName}</p>
                        <p className="text-slate-500">
                          {item.user?.email} • {item.user?.userType}
                        </p>
                      </td>
                      <td className="py-3 pr-4 uppercase text-slate-600">{item.provider}</td>
                      <td className="py-3 pr-4">
                        <p className="capitalize text-slate-800">
                          {item.detectedGender || 'Pending review'}
                        </p>
                        {item.confidenceScore !== null && (
                          <p className="text-slate-500">{item.confidenceScore}% conf.</p>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={item.status} />
                        {item.rejectionReason && (
                          <p className="mt-1 max-w-xs text-[11px] text-rose-600">
                            {item.rejectionReason}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <AuthFileButton path={item.imagePath} label="Inspect Photo" />
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {item.status !== 'approved' && (
                            <button
                              type="button"
                              disabled={acting}
                              onClick={() => handleApproveFace(item.id)}
                              className="inline-flex items-center gap-1 rounded-sm bg-emerald-600 px-2.5 py-1.5 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </button>
                          )}
                          {item.status === 'approved' && (
                            <span className="inline-flex items-center gap-1 rounded-sm border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approved
                            </span>
                          )}
                          {item.status !== 'rejected' && (
                            <button
                              type="button"
                              disabled={acting}
                              onClick={() => {
                                setRejectModal({
                                  type: 'face',
                                  id: item.id,
                                  label: item.user?.fullName,
                                });
                                setRejectReason('');
                              }}
                              className="inline-flex items-center gap-1 rounded-sm border border-rose-200 bg-white px-2.5 py-1.5 font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              {item.status === 'approved' ? 'Revoke' : 'Reject'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Drivers & RC Tab */}
      {!loading && activeTab === 'drivers' && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">Drivers & Vehicle RC Verification</h2>
            <select
              value={driverStatusFilter}
              onChange={(e) => setDriverStatusFilter(e.target.value)}
              className="rounded-sm border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium outline-none focus:border-rose-500"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {drivers.length === 0 ? (
            <div className="rounded-sm border border-slate-200 bg-white py-12 text-center text-xs text-slate-500">
              No drivers found.
            </div>
          ) : (
            drivers.map((d) => (
              <div
                key={d.id}
                className="rounded-sm border border-slate-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{d.user?.fullName}</h3>
                      <StatusBadge status={d.verificationStatus} />
                      <StatusBadge
                        status={d.user?.faceVerificationStatus}
                        label={`Face: ${d.user?.faceVerificationStatus}`}
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {d.user?.email} · {d.user?.phone} · License:{' '}
                      <span className="font-mono font-medium text-slate-700">
                        {d.licenseNumber || 'Not provided'}
                      </span>{' '}
                      {d.licenseExpiry && `(Exp: ${d.licenseExpiry})`}
                    </p>
                    {d.verificationStatus === 'approved' && d.verifiedAt && (
                      <p className="mt-0.5 text-[11px] text-emerald-700">
                        Approved on {formatDateTime(d.verifiedAt)}
                      </p>
                    )}
                    {d.verificationStatus === 'rejected' && d.rejectionReason && (
                      <p className="mt-0.5 text-[11px] text-rose-600">
                        Rejected: {d.rejectionReason}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <AuthFileButton path={d.licenseDocumentPath} label="License Doc" />
                    {d.verificationStatus !== 'approved' ? (
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => handleApproveDriver(d.id)}
                        className="inline-flex items-center gap-1 rounded-sm bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve Driver
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-sm border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verified Driver
                      </span>
                    )}
                    {d.verificationStatus !== 'rejected' && (
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => {
                          setRejectModal({ type: 'driver', id: d.id, label: d.user?.fullName });
                          setRejectReason('');
                        }}
                        className="rounded-sm border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                      >
                        {d.verificationStatus === 'approved' ? 'Revoke' : 'Reject Driver'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Vehicles */}
                <div className="mt-4">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Vehicles ({d.vehicles?.length || 0})
                  </p>
                  {d.vehicles?.length === 0 ? (
                    <p className="text-xs text-slate-400">No vehicles uploaded yet.</p>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {d.vehicles.map((v) => (
                        <div
                          key={v.id}
                          className="rounded-sm border border-slate-200 bg-slate-50/70 p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-mono text-xs font-semibold text-slate-900">
                                {v.registrationNumber} · {v.vehicleType.toUpperCase()}
                              </p>
                              <p className="text-xs text-slate-600">
                                {v.color} {v.make} {v.model} ({v.year})
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                RC: <span className="font-mono font-medium">{v.rcNumber}</span>{' '}
                                {v.rcExpiry && `· Exp: ${v.rcExpiry}`}
                              </p>
                              {v.rcVerificationStatus === 'approved' && v.verifiedAt && (
                                <p className="mt-0.5 text-[11px] text-emerald-700">
                                  RC approved on {formatDateTime(v.verifiedAt)}
                                </p>
                              )}
                              {v.rcVerificationStatus === 'rejected' && v.rejectionReason && (
                                <p className="mt-0.5 text-[11px] text-rose-600">
                                  Rejected: {v.rejectionReason}
                                </p>
                              )}
                            </div>
                            <StatusBadge status={v.rcVerificationStatus} />
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-1.5">
                            <AuthFileButton path={v.rcDocumentPath} label="View RC" />
                            {v.vehiclePhotoPath && (
                              <AuthFileButton path={v.vehiclePhotoPath} label="Vehicle Photo" />
                            )}
                            {v.rcVerificationStatus !== 'approved' ? (
                              <button
                                type="button"
                                disabled={acting}
                                onClick={() => handleApproveVehicle(v.id)}
                                className="inline-flex items-center gap-1 rounded-sm bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Approve RC
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-sm border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                RC Verified
                              </span>
                            )}
                            {v.rcVerificationStatus !== 'rejected' && (
                              <button
                                type="button"
                                disabled={acting}
                                onClick={() => {
                                  setRejectModal({
                                    type: 'vehicle',
                                    id: v.id,
                                    label: v.registrationNumber,
                                  });
                                  setRejectReason('');
                                }}
                                className="rounded-sm border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                              >
                                {v.rcVerificationStatus === 'approved' ? 'Revoke' : 'Reject RC'}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Users Tab */}
      {!loading && activeTab === 'users' && (
        <div className="mt-6 rounded-sm bg-white p-6 shadow-xs ring-1 ring-slate-200">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900">All Users</h2>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name, email, phone..."
                  className="rounded-sm border border-slate-200 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-rose-400"
                />
              </div>
              <select
                value={userTypeFilter}
                onChange={(e) => setUserTypeFilter(e.target.value)}
                className="rounded-sm border border-slate-200 px-3 py-1.5 text-xs font-semibold outline-none"
              >
                <option value="">All Roles</option>
                <option value="passenger">Passenger</option>
                <option value="driver">Driver</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">User</th>
                  <th className="py-2.5 pr-4 font-semibold">Role</th>
                  <th className="py-2.5 pr-4 font-semibold">Face Auth</th>
                  <th className="py-2.5 pr-4 font-semibold">Account</th>
                  <th className="py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usersList.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900">{u.fullName}</p>
                      <p className="text-slate-500">
                        {u.email} • {u.phone}
                      </p>
                    </td>
                    <td className="py-3 pr-4 capitalize text-slate-700">{u.userType}</td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={u.faceVerificationStatus} />
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={u.isActive ? 'active' : 'inactive'} />
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => handleToggleUserActive(u)}
                        className={cn(
                          'rounded-sm px-2.5 py-1.5 font-semibold transition disabled:opacity-50',
                          u.isActive
                            ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        )}
                      >
                        {u.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Rides Tab */}
      {!loading && activeTab === 'rides' && (
        <div className="mt-6 rounded-sm bg-white p-6 shadow-xs ring-1 ring-slate-200">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-slate-900">All Rides</h2>
            <select
              value={rideStatusFilter}
              onChange={(e) => setRideStatusFilter(e.target.value)}
              className="rounded-sm border border-slate-200 px-3 py-1.5 text-xs font-semibold outline-none"
            >
              <option value="">All Statuses</option>
              <option value="requested">Requested</option>
              <option value="accepted">Accepted</option>
              <option value="arrived">Arrived</option>
              <option value="started">Started</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-semibold">Ride</th>
                  <th className="py-2.5 pr-4 font-semibold">Passenger / Driver</th>
                  <th className="py-2.5 pr-4 font-semibold">Fare</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                  <th className="py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rides.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 pr-4">
                      <p className="font-mono font-bold text-slate-800">{r.rideCode}</p>
                      <p className="text-slate-600">
                        {r.pickupAddress} → {r.dropoffAddress}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {1 + (r.coPassengerCount || 0)} rider(s)
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-800">{r.passenger?.fullName}</p>
                      <p className="text-slate-500">
                        Driver: {r.driver?.fullName || 'Unassigned'}
                      </p>
                    </td>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {formatCurrency(r.finalFare || r.estimatedFare)}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setRideModal(r);
                          setRideOverride({
                            status: r.status,
                            finalFare: String(r.finalFare || r.estimatedFare),
                            paymentStatus: r.paymentStatus,
                            reason: '',
                          });
                        }}
                        className="rounded-sm bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-700"
                      >
                        Override
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Settlements Tab */}
      {!loading && activeTab === 'settlements' && <AdminSettlementsPanel />}

      {/* Service Zones Tab */}
      {!loading && activeTab === 'zones' && <AdminZonesPanel />}

      {/* Reviews & Contact Messages Tab */}
      {!loading && activeTab === 'feedback' && <AdminFeedbackPanel />}

      {/* Audit Logs Tab */}
      {!loading && activeTab === 'logs' && (
        <div className="mt-6 rounded-sm bg-white p-6 shadow-xs ring-1 ring-slate-200">
          <h2 className="mb-4 text-lg font-bold text-slate-900">Admin Audit Logs</h2>
          <div className="space-y-2">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-slate-50 px-4 py-2.5 text-xs ring-1 ring-slate-100"
              >
                <div>
                  <span className="font-mono font-bold text-rose-700">{log.action}</span>
                  <span className="mx-2 text-slate-300">|</span>
                  <span className="text-slate-700">
                    {log.targetType} #{log.targetId}
                  </span>
                  <span className="ml-2 text-slate-500">
                    by {log.admin?.fullName || 'System'}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">{formatDateTime(log.createdAt)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Admin Tab */}
      {activeTab === 'create-admin' && isSuperAdmin && (
        <div className="mt-6 max-w-lg rounded-sm bg-white p-6 shadow-xs ring-1 ring-slate-200">
          <h2 className="text-lg font-bold text-slate-900">Create New Admin</h2>
          <form onSubmit={handleCreateAdmin} className="mt-4 space-y-3">
            <input
              type="text"
              required
              placeholder="Full name"
              value={adminForm.fullName}
              onChange={(e) => setAdminForm({ ...adminForm, fullName: e.target.value })}
              className="w-full rounded-sm border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400"
            />
            <input
              type="email"
              required
              placeholder="Email"
              value={adminForm.email}
              onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
              className="w-full rounded-sm border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400"
            />
            <input
              type="tel"
              required
              placeholder="Phone"
              value={adminForm.phone}
              onChange={(e) => setAdminForm({ ...adminForm, phone: e.target.value })}
              className="w-full rounded-sm border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Password (min 8 chars)"
              value={adminForm.password}
              onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
              className="w-full rounded-sm border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Department"
                value={adminForm.department}
                onChange={(e) => setAdminForm({ ...adminForm, department: e.target.value })}
                className="rounded-sm border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-400"
              />
              <input
                type="text"
                placeholder="Designation"
                value={adminForm.designation}
                onChange={(e) => setAdminForm({ ...adminForm, designation: e.target.value })}
                className="rounded-sm border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-400"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={adminForm.isSuperAdmin}
                onChange={(e) => setAdminForm({ ...adminForm, isSuperAdmin: e.target.checked })}
                className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              Grant Super Admin privileges
            </label>
            <button
              type="submit"
              disabled={acting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-sm bg-[#ffb7c5] py-2.5 text-sm font-semibold text-slate-900 hover:bg-[#ffa0b3] disabled:opacity-60"
            >
              {acting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Admin Account
            </button>
          </form>
        </div>
      )}

      {/* Reject Reason Modal */}
      <Modal
        open={Boolean(rejectModal)}
        onClose={() => setRejectModal(null)}
        title={`Reject ${rejectModal?.type?.toUpperCase() || ''}: ${rejectModal?.label || ''}`}
        subtitle="A clear rejection reason helps the user re-submit properly."
        size="sm"
      >
        <form onSubmit={handleConfirmReject} className="space-y-4">
          <textarea
            required
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Blurry RC document / face not clearly visible"
            className="w-full rounded-sm border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-400"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectModal(null)}
              className="rounded-sm bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={acting}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#ffb7c5] px-4 py-2 text-xs font-bold text-slate-900 hover:bg-[#ffa0b3]"
            >
              {acting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Confirm Reject
            </button>
          </div>
        </form>
      </Modal>

      {/* Ride Override Modal */}
      <Modal
        open={Boolean(rideModal)}
        onClose={() => setRideModal(null)}
        title={`Override Ride ${rideModal?.rideCode || ''}`}
        size="sm"
      >
        <form onSubmit={handleOverrideRide} className="space-y-3">
          <select
            value={rideOverride.status}
            onChange={(e) => setRideOverride({ ...rideOverride, status: e.target.value })}
            className="w-full rounded-sm border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="requested">Requested</option>
            <option value="accepted">Accepted</option>
            <option value="arrived">Arrived</option>
            <option value="started">Started</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <PinkInput
            label="Final Fare"
            numericMode="decimal"
            prefix="₹"
            placeholder="0.00"
            value={rideOverride.finalFare}
            onChange={(e) => setRideOverride({ ...rideOverride, finalFare: e.target.value })}
          />
          <select
            value={rideOverride.paymentStatus}
            onChange={(e) => setRideOverride({ ...rideOverride, paymentStatus: e.target.value })}
            className="w-full rounded-sm border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="pending">Pending</option>
            <option value="paid">Paid</option>
            <option value="refunded">Refunded</option>
          </select>
          <input
            type="text"
            placeholder="Reason / note"
            value={rideOverride.reason}
            onChange={(e) => setRideOverride({ ...rideOverride, reason: e.target.value })}
            className="w-full rounded-sm border border-slate-200 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRideModal(null)}
              className="rounded-sm bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={acting}
              className="rounded-sm bg-[#ffb7c5] px-4 py-2 text-xs font-bold text-slate-900 hover:bg-[#ffa0b3]"
            >
              Save Override
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
