import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Activity,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  ReceiptText,
  Search,
  Tag,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtimeEvent } from '../context/RealtimeContext.jsx';
import { apiRequest, formatApiError } from '../lib/api.js';
import { cn, formatCurrency, formatDateTime, formatRiderSummary } from '../lib/utils.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { CustomerInvoiceModal } from '../components/CustomerInvoiceModal.jsx';

export function RidesAndInvoicesPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  const [fareConfig, setFareConfig] = useState(null);
  const [summary, setSummary] = useState({
    totalRides: 0,
    liveCount: 0,
    completedCount: 0,
    cancelledCount: 0,
    invoicesCount: 0,
    totalCompletedFare: 0,
    totalInvoiceValue: 0,
    totalDiscounts: 0,
  });
  const [liveRides, setLiveRides] = useState([]);
  const [completedRides, setCompletedRides] = useState([]);
  const [cancelledRides, setCancelledRides] = useState([]);

  const loadOverview = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const params = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
        const res = await apiRequest(`/invoices/overview${params}`);
        setFareConfig(res.fareConfig || null);
        setSummary(res.summary || {});
        setLiveRides(res.liveRides || []);
        setCompletedRides(res.completedRides || []);
        setCancelledRides(res.cancelledRides || []);
      } catch (err) {
        if (!silent) toast.error(formatApiError(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [search]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadOverview();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadOverview]);

  useRealtimeEvent(
    ['ride:created', 'ride:updated', 'invoice:generated', 'pricing:updated'],
    () => {
      loadOverview({ silent: true });
    }
  );

  const showLive = sectionFilter === 'all' || sectionFilter === 'live';
  const showCompleted = sectionFilter === 'all' || sectionFilter === 'completed';
  const showCancelled = sectionFilter === 'all' || sectionFilter === 'cancelled';

  return (
    <div className="w-full px-4 pb-16 pt-5 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold text-slate-900 sm:text-xl">
            <ReceiptText className="h-5 w-5 text-rose-600" />
            Live Rides & Customer Invoices
          </h1>
          <p className="text-xs text-slate-500">
            Unified real-time view of active rides, completed rides, and auto-generated customer
            invoices synced with Admin Fare Config.
          </p>
        </div>

        {fareConfig && (
          <div className="inline-flex flex-wrap items-center gap-2 rounded-sm border border-[#ffb7c5] bg-[#fff5f7] px-3 py-1.5 text-[11px] font-medium text-slate-800">
            <Tag className="h-3.5 w-3.5 text-rose-600" />
            <span>Admin Rate Card:</span>
            <span>Base {formatCurrency(fareConfig.baseFare)}</span>
            <span className="text-slate-300">·</span>
            <span>{formatCurrency(fareConfig.perKmFare)}/km</span>
            <span className="text-slate-300">·</span>
            <span>Min {formatCurrency(fareConfig.minFare)}</span>
            {Number(fareConfig.coPassengerFee || 0) > 0 && (
              <>
                <span className="text-slate-300">·</span>
                <span>+{formatCurrency(fareConfig.coPassengerFee)}/co-pax</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* KPI Summary Strip */}
      <div className="mt-4 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-sm border border-sky-200 bg-sky-50/50 p-3">
          <p className="text-[11px] font-medium text-sky-800">Live Rides</p>
          <p className="mt-0.5 text-xl font-semibold text-sky-900">{summary.liveCount || 0}</p>
        </div>
        <div className="rounded-sm border border-emerald-200 bg-emerald-50/50 p-3">
          <p className="text-[11px] font-medium text-emerald-800">Completed Rides</p>
          <p className="mt-0.5 text-xl font-semibold text-emerald-900">
            {summary.completedCount || 0}
          </p>
        </div>
        <div className="rounded-sm border border-slate-200 bg-white p-3">
          <p className="text-[11px] font-medium text-slate-500">Invoices Generated</p>
          <p className="mt-0.5 text-xl font-semibold text-slate-900">
            {summary.invoicesCount || 0}
          </p>
        </div>
        <div className="rounded-sm border border-slate-200 bg-white p-3">
          <p className="text-[11px] font-medium text-slate-500">Total Completed Fare</p>
          <p className="mt-0.5 text-xl font-semibold text-slate-900">
            {formatCurrency(summary.totalCompletedFare || 0)}
          </p>
        </div>
        <div className="rounded-sm border border-[#ffb7c5] bg-[#fff5f7] p-3">
          <p className="text-[11px] font-medium text-rose-700">Total Invoice Value</p>
          <p className="mt-0.5 text-xl font-semibold text-slate-900">
            {formatCurrency(summary.totalInvoiceValue || 0)}
          </p>
        </div>
        <div className="rounded-sm border border-slate-200 bg-white p-3">
          <p className="text-[11px] font-medium text-slate-500">Total Discounts</p>
          <p className="mt-0.5 text-xl font-semibold text-slate-900">
            {formatCurrency(summary.totalDiscounts || 0)}
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {[
            { id: 'all', label: `All (${summary.totalRides || 0})` },
            { id: 'live', label: `Live (${summary.liveCount || 0})` },
            { id: 'completed', label: `Completed & Invoices (${summary.completedCount || 0})` },
            { id: 'cancelled', label: `Cancelled (${summary.cancelledCount || 0})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionFilter(tab.id)}
              className={cn(
                'rounded-sm px-3 py-1.5 text-xs font-medium transition',
                sectionFilter === tab.id
                  ? 'bg-[#ffb7c5] text-slate-900'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ride, invoice, name, location..."
            className="w-full rounded-sm border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-[#ffb7c5]"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-14 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#ffb7c5]" />
          Loading live rides and invoices...
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {/* LIVE RIDES */}
          {showLive && (
            <section className="rounded-sm border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center gap-2">
                <Activity className="h-4 w-4 text-sky-600" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Live Rides ({liveRides.length})
                </h2>
              </div>

              {liveRides.length === 0 ? (
                <div className="rounded-sm border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
                  No active rides right now.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Ride</th>
                        <th className="px-3 py-2.5">Passenger</th>
                        <th className="px-3 py-2.5">Driver / Auto</th>
                        <th className="px-3 py-2.5">Route</th>
                        <th className="px-3 py-2.5">Fare</th>
                        <th className="px-3 py-2.5">Status</th>
                        {user?.userType !== 'driver' && <th className="px-3 py-2.5">OTP</th>}
                        <th className="px-3 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {liveRides.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-3 py-2.5">
                            <p className="font-mono font-medium text-slate-900">{r.rideCode}</p>
                            <p className="text-[11px] text-slate-500">
                              {formatDateTime(r.createdAt)}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-slate-900">
                              {r.passenger?.fullName || '—'}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {formatRiderSummary(r.coPassengerCount)}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            {r.driver ? (
                              <>
                                <p className="font-medium text-slate-900">{r.driver.fullName}</p>
                                <p className="font-mono text-[11px] text-slate-500">
                                  {r.vehicle?.registrationNumber || 'Auto'}
                                </p>
                              </>
                            ) : (
                              <span className="text-[11px] text-amber-700">Finding driver...</span>
                            )}
                          </td>
                          <td className="max-w-[260px] px-3 py-2.5 text-slate-700">
                            <p className="truncate">{r.pickupAddress}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              → {r.dropoffAddress} ({r.distanceKm} km)
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-slate-900">
                            {formatCurrency(r.totalFare)}
                            {r.discountAmount > 0 && (
                              <span className="block text-[10px] font-normal text-emerald-700">
                                -{formatCurrency(r.discountAmount)} off
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <StatusBadge status={r.status} />
                          </td>
                          {user?.userType !== 'driver' && (
                            <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold text-slate-800">
                              {['requested', 'accepted', 'arrived'].includes(r.status) && r.otp ? (
                                r.otp
                              ) : r.status === 'started' ? (
                                <span className="font-sans text-[11px] font-medium text-emerald-700">
                                  Verified
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                          )}
                          <td className="whitespace-nowrap px-3 py-2.5 text-right">
                            <Link
                              to={`/rides/${r.id}`}
                              className="inline-flex items-center gap-1 rounded-sm bg-[#ffb7c5] px-2.5 py-1 text-xs font-medium text-slate-900 hover:bg-[#ffa0b3]"
                            >
                              Track
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* COMPLETED RIDES & AUTO-GENERATED INVOICES */}
          {showCompleted && (
            <section className="rounded-sm border border-slate-200 bg-white p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-sm font-semibold text-slate-900">
                    Completed Rides & Auto-Generated Customer Invoices ({completedRides.length})
                  </h2>
                </div>
                <span className="text-[11px] text-slate-500">
                  Invoice value always matches total ride fare based on Admin Fare Config.
                </span>
              </div>

              {completedRides.length === 0 ? (
                <div className="rounded-sm border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
                  No completed rides yet. Invoices are automatically generated when rides complete.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Invoice No / Ride</th>
                        <th className="px-3 py-2.5">Passenger</th>
                        <th className="px-3 py-2.5">Driver / Auto</th>
                        <th className="px-3 py-2.5">Distance & Riders</th>
                        <th className="px-3 py-2.5">Total Fare</th>
                        <th className="px-3 py-2.5">Invoice Value</th>
                        <th className="px-3 py-2.5">Payment</th>
                        <th className="px-3 py-2.5">Completed</th>
                        <th className="px-3 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {completedRides.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-3 py-2.5">
                            <p className="font-mono font-semibold text-slate-900">
                              {r.invoice?.invoiceNumber || 'Auto-generating...'}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">{r.rideCode}</p>
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-slate-900">
                              {r.passenger?.fullName || '—'}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {r.passenger?.phone || ''}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-slate-900">
                              {r.driver?.fullName || '—'}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {r.vehicle?.registrationNumber || 'Auto'}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                            <p>{r.distanceKm} km</p>
                            <p className="text-[11px] text-slate-500">
                              {formatRiderSummary(r.coPassengerCount)}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-slate-900">
                            {formatCurrency(r.totalFare)}
                            {r.discountAmount > 0 && (
                              <span className="block text-[10px] font-normal text-emerald-700">
                                -{formatCurrency(r.discountAmount)} ({r.appliedOfferCode})
                              </span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-emerald-800">
                            {formatCurrency(r.invoice?.totalAmount ?? r.totalFare)}
                          </td>
                          <td className="px-3 py-2.5">
                            <StatusBadge status={r.paymentStatus} />
                            <span className="mt-0.5 block text-[10px] uppercase text-slate-500">
                              {r.paymentMethod}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                            {formatDateTime(r.completedAt)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {r.invoice && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedInvoice(r.invoice)}
                                  className="inline-flex items-center gap-1 rounded-sm bg-[#ffb7c5] px-2.5 py-1 text-xs font-medium text-slate-900 hover:bg-[#ffa0b3]"
                                >
                                  <FileText className="h-3 w-3" />
                                  Invoice
                                </button>
                              )}
                              <Link
                                to={`/rides/${r.id}`}
                                className="inline-flex items-center gap-1 rounded-sm border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                View
                              </Link>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* CANCELLED RIDES */}
          {showCancelled && cancelledRides.length > 0 && (
            <section className="rounded-sm border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center gap-2">
                <XCircle className="h-4 w-4 text-rose-600" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Cancelled Rides ({cancelledRides.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Ride Code</th>
                      <th className="px-3 py-2.5">Passenger</th>
                      <th className="px-3 py-2.5">Route</th>
                      <th className="px-3 py-2.5">Est. Fare</th>
                      <th className="px-3 py-2.5">Cancelled At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cancelledRides.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-800">
                          {r.rideCode}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {r.passenger?.fullName || '—'}
                        </td>
                        <td className="max-w-[320px] truncate px-3 py-2.5 text-slate-600">
                          {r.pickupAddress} → {r.dropoffAddress}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                          {formatCurrency(r.estimatedFare)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                          {formatDateTime(r.cancelledAt || r.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      <CustomerInvoiceModal
        invoice={selectedInvoice}
        onClose={() => setSelectedInvoice(null)}
      />
    </div>
  );
}
