import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Banknote, Building2, FileText, Loader2, Save, Wallet } from 'lucide-react';
import { apiRequest, formatApiError } from '../lib/api.js';
import { dateToIso, isoToDisplayDate } from '../lib/parsers.js';
import { formatCurrency, formatDateTime } from '../lib/utils.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtimeEvent } from '../context/RealtimeContext.jsx';
import { PinkInput } from './PinkInput.jsx';
import { PinkDatePicker } from './PinkDatePicker.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { SettlementInvoiceModal } from './SettlementInvoiceModal.jsx';

function getTodayIstIso() {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return dateToIso(new Date());
  }
}

export function DriverSettlementsPanel() {
  const { user } = useAuth();
  const [selectedDate, setSelectedDate] = useState(getTodayIstIso);
  const [loading, setLoading] = useState(true);
  const [savingFinancials, setSavingFinancials] = useState(false);
  const [invoiceData, setInvoiceData] = useState(null);

  const [financialForm, setFinancialForm] = useState({
    bankAccountName: '',
    bankAccountNumber: '',
    bankIfscCode: '',
    bankName: '',
    upiId: '',
  });
  const [financialConfigured, setFinancialConfigured] = useState(false);
  const [dailySummary, setDailySummary] = useState(null);
  const [totals, setTotals] = useState({
    grossRevenue: 0,
    commissionAmount: 0,
    deductions: 0,
    bonusAmount: 0,
    netPayout: 0,
  });
  const [settlements, setSettlements] = useState([]);

  const loadSettlements = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiRequest(`/drivers/me/settlements?date=${encodeURIComponent(selectedDate)}`);
        const fd = res.financialDetails || {};
        setFinancialForm({
          bankAccountName: fd.bankAccountName || '',
          bankAccountNumber: fd.bankAccountNumber || '',
          bankIfscCode: fd.bankIfscCode || '',
          bankName: fd.bankName || '',
          upiId: fd.upiId || '',
        });
        setFinancialConfigured(Boolean(fd.isConfigured));
        setDailySummary(res.dailySummary || null);
        setTotals(
          res.totals || {
            grossRevenue: 0,
            commissionAmount: 0,
            deductions: 0,
            bonusAmount: 0,
            netPayout: 0,
          }
        );
        setSettlements(res.settlements || []);
      } catch (err) {
        if (!silent) toast.error(formatApiError(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [selectedDate]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadSettlements();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadSettlements]);

  useRealtimeEvent(['settlement:updated', 'ride:updated', 'driver:updated'], () => {
    loadSettlements({ silent: true });
  });

  const openInvoice = (settlement) => {
    if (!settlement) return;
    setInvoiceData({
      ...settlement,
      driverName: user?.fullName || 'Driver',
      driverPhone: user?.phone || '',
      driverEmail: user?.email || '',
      financialDetails: {
        bankAccountName: financialForm.bankAccountName,
        bankAccountNumber: financialForm.bankAccountNumber,
        bankIfscCode: financialForm.bankIfscCode,
        bankName: financialForm.bankName,
        upiId: financialForm.upiId,
      },
    });
  };

  const handleSaveFinancials = async (e) => {
    e.preventDefault();
    setSavingFinancials(true);
    try {
      const res = await apiRequest('/drivers/me/financial-details', {
        method: 'PATCH',
        body: {
          bankAccountName: financialForm.bankAccountName.trim(),
          bankAccountNumber: financialForm.bankAccountNumber.trim(),
          bankIfscCode: financialForm.bankIfscCode.trim().toUpperCase(),
          bankName: financialForm.bankName.trim(),
          upiId: financialForm.upiId.trim(),
        },
      });
      setFinancialConfigured(Boolean(res.financialDetails?.isConfigured));
      toast.success(res.message || 'Financial details saved.');
      await loadSettlements({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setSavingFinancials(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Financial / Payout Details Card */}
      <div className="rounded-sm border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-rose-600" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Payout & Financial Details
              </h2>
              <p className="text-xs text-slate-500">
                Add your UPI ID or bank account so admin can settle your daily ride earnings.
              </p>
            </div>
          </div>
          <StatusBadge
            status={financialConfigured ? 'verified' : 'pending'}
            label={financialConfigured ? 'Payout Ready' : 'Not Configured'}
          />
        </div>

        <form onSubmit={handleSaveFinancials} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <PinkInput
              label="Account Holder Name"
              placeholder="e.g. Kavitha Devi"
              value={financialForm.bankAccountName}
              onChange={(e) =>
                setFinancialForm((f) => ({ ...f, bankAccountName: e.target.value }))
              }
            />
            <PinkInput
              label="Bank Account Number"
              placeholder="e.g. 123456789012"
              value={financialForm.bankAccountNumber}
              onChange={(e) =>
                setFinancialForm((f) => ({ ...f, bankAccountNumber: e.target.value }))
              }
            />
            <PinkInput
              label="IFSC Code"
              placeholder="e.g. SBIN0001234"
              maxLength={11}
              value={financialForm.bankIfscCode}
              onChange={(e) =>
                setFinancialForm((f) => ({ ...f, bankIfscCode: e.target.value.toUpperCase() }))
              }
            />
            <PinkInput
              label="Bank Name"
              placeholder="e.g. State Bank of India"
              value={financialForm.bankName}
              onChange={(e) => setFinancialForm((f) => ({ ...f, bankName: e.target.value }))}
            />
            <PinkInput
              label="UPI ID (GPay / PhonePe / Paytm)"
              placeholder="e.g. kavitha@okaxis"
              value={financialForm.upiId}
              onChange={(e) => setFinancialForm((f) => ({ ...f, upiId: e.target.value }))}
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingFinancials}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#ffb7c5] px-4 py-2 text-xs font-medium text-slate-900 transition hover:bg-[#ffa0b3] disabled:opacity-60"
            >
              {savingFinancials ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Financial Details
            </button>
          </div>
        </form>
      </div>

      {/* Daily Revenue Overview */}
      <div className="rounded-sm border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-rose-600" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Daily Revenue & Settlement Summary
              </h2>
              <p className="text-xs text-slate-500">
                Showing completed auto ride revenue for {isoToDisplayDate(selectedDate) || selectedDate}
              </p>
            </div>
          </div>

          <div className="w-full sm:w-44">
            <PinkDatePicker
              label="Select Date"
              value={selectedDate}
              onChange={(iso) => {
                if (iso) setSelectedDate(iso);
              }}
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:grid-cols-4">
          <div className="rounded-sm border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-[11px] font-medium text-slate-500">Completed Rides (Day)</p>
            <p className="mt-1 text-lg font-semibold text-slate-900">
              {dailySummary?.completedRidesCount ?? 0}
            </p>
          </div>
          <div className="rounded-sm border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-[11px] font-medium text-slate-500">Day Revenue</p>
            <p className="mt-1 text-lg font-semibold text-slate-900">
              {formatCurrency(dailySummary?.grossRevenue ?? 0)}
            </p>
          </div>
          <div className="rounded-sm border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-[11px] font-medium text-slate-500">Day Settlement Status</p>
            <div className="mt-1.5">
              <StatusBadge status={dailySummary?.status || 'no_revenue'} />
            </div>
          </div>
          <div className="rounded-sm border border-emerald-200 bg-emerald-50/60 p-3.5">
            <p className="text-[11px] font-medium text-emerald-800">Total Net Settled (All Time)</p>
            <p className="mt-1 text-lg font-semibold text-emerald-800">
              {formatCurrency(totals.netPayout)}
            </p>
          </div>
        </div>

        {dailySummary?.settlement && (
          <div className="mt-3 rounded-sm border border-emerald-200 bg-emerald-50/50 p-3 text-xs text-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-emerald-800">
                Settled for {isoToDisplayDate(dailySummary.settlement.settlementDate)}:{' '}
                {formatCurrency(dailySummary.settlement.netPayout)}
              </span>
              <span className="text-slate-600">
                Commission: {dailySummary.settlement.commissionPercent}% (
                {formatCurrency(dailySummary.settlement.commissionAmount)}) · Method:{' '}
                <span className="uppercase">{dailySummary.settlement.paymentMethod.replace('_', ' ')}</span>
                {dailySummary.settlement.paymentReference
                  ? ` · Ref: ${dailySummary.settlement.paymentReference}`
                  : ''}
              </span>
              <button
                type="button"
                onClick={() => openInvoice(dailySummary.settlement)}
                className="inline-flex items-center gap-1 rounded-sm bg-[#ffb7c5] px-2.5 py-1 text-xs font-medium text-slate-900 transition hover:bg-[#ffa0b3]"
              >
                <FileText className="h-3.5 w-3.5" />
                View Invoice
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Settlement History Table */}
      <div className="rounded-sm border border-slate-200 bg-white p-5">
        <div className="mb-3 flex items-center gap-2">
          <Banknote className="h-4 w-4 text-rose-600" />
          <h2 className="text-sm font-semibold text-slate-900">Settlement History</h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#ffb7c5]" />
            Loading settlements...
          </div>
        ) : settlements.length === 0 ? (
          <div className="rounded-sm border border-dashed border-slate-200 bg-slate-50 py-10 text-center text-xs text-slate-500">
            No settlements recorded yet. Once you complete rides and admin settles your day earnings,
            they will appear here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Rides</th>
                  <th className="px-3 py-2.5">Gross Revenue</th>
                  <th className="px-3 py-2.5">Commission</th>
                  <th className="px-3 py-2.5">Deductions</th>
                  <th className="px-3 py-2.5">Bonus</th>
                  <th className="px-3 py-2.5">Net Payout</th>
                  <th className="px-3 py-2.5">Method / Ref</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Settled At</th>
                  <th className="px-3 py-2.5 text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {settlements.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900">
                      {isoToDisplayDate(s.settlementDate) || s.settlementDate}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{s.completedRidesCount}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900">
                      {formatCurrency(s.grossRevenue)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-rose-700">
                      {s.commissionPercent}% ({formatCurrency(s.commissionAmount)})
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                      {formatCurrency(s.deductions)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-emerald-700">
                      {formatCurrency(s.bonusAmount)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-emerald-800">
                      {formatCurrency(s.netPayout)}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      <span className="uppercase">{s.paymentMethod.replace('_', ' ')}</span>
                      {s.paymentReference && (
                        <span className="block font-mono text-[11px] text-slate-500">
                          {s.paymentReference}
                        </span>
                      )}
                      {s.notes && (
                        <span className="block max-w-[180px] truncate text-[11px] text-slate-400">
                          {s.notes}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                      {formatDateTime(s.settledAt)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openInvoice(s)}
                        className="inline-flex items-center gap-1 rounded-sm border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-[#fff0f3] hover:text-slate-900"
                      >
                        <FileText className="h-3 w-3" />
                        Invoice
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <SettlementInvoiceModal invoice={invoiceData} onClose={() => setInvoiceData(null)} />
    </div>
  );
}
