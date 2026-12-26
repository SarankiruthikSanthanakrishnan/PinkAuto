import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Banknote, CheckCircle2, Edit3, FileText, Loader2, Wallet } from 'lucide-react';
import { apiRequest, formatApiError } from '../lib/api.js';
import { dateToIso, isoToDisplayDate, parseDecimal } from '../lib/parsers.js';
import { formatCurrency, formatDateTime } from '../lib/utils.js';
import { useRealtimeEvent } from '../context/RealtimeContext.jsx';
import { PinkDatePicker } from './PinkDatePicker.jsx';
import { PinkInput } from './PinkInput.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { Modal } from './Modal.jsx';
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

function roundMoney(num) {
  return Math.round((Number(num) || 0) * 100) / 100;
}

export function AdminSettlementsPanel() {
  const [selectedDate, setSelectedDate] = useState(getTodayIstIso);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [summary, setSummary] = useState({
    totalDailyRevenue: 0,
    totalRides: 0,
    driversWithRevenue: 0,
    pendingSettlements: 0,
    settledCount: 0,
    totalCommission: 0,
    totalNetPayout: 0,
  });
  const [dailyRows, setDailyRows] = useState([]);
  const [history, setHistory] = useState([]);

  // Settlement modal state (create or edit)
  const [modalRow, setModalRow] = useState(null);
  const [invoiceData, setInvoiceData] = useState(null);
  const [form, setForm] = useState({
    commissionPercent: '10',
    deductions: '0',
    bonusAmount: '0',
    paymentMethod: 'upi',
    paymentReference: '',
    notes: '',
  });

  const loadSettlements = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiRequest(`/admin/settlements?date=${encodeURIComponent(selectedDate)}`);
        setSummary(res.summary || {});
        setDailyRows(res.dailyRows || []);
        setHistory(res.history || []);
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

  const openInvoiceFromDailyRow = (row) => {
    if (!row?.settlement) return;
    setInvoiceData({
      ...row.settlement,
      driverName: row.fullName,
      driverPhone: row.phone,
      driverEmail: row.email,
      financialDetails: row.financialDetails,
    });
  };

  const openInvoiceFromHistory = (s) => {
    setInvoiceData({
      ...s,
      financialDetails: {
        bankAccountName: s.bankAccountName || '',
        bankAccountNumber: s.bankAccountNumber || '',
        bankIfscCode: s.bankIfscCode || '',
        bankName: s.bankName || '',
        upiId: s.upiId || '',
      },
    });
  };

  const openSettleModal = (row) => {
    const existing = row.settlement;
    setModalRow(row);
    setForm({
      commissionPercent: existing ? String(existing.commissionPercent) : '10',
      deductions: existing ? String(existing.deductions) : '0',
      bonusAmount: existing ? String(existing.bonusAmount) : '0',
      paymentMethod:
        existing?.paymentMethod ||
        (row.financialDetails?.upiId
          ? 'upi'
          : row.financialDetails?.bankAccountNumber
          ? 'bank_transfer'
          : 'upi'),
      paymentReference: existing?.paymentReference || '',
      notes: existing?.notes || '',
    });
  };

  const handleSubmitSettlement = async (e) => {
    e.preventDefault();
    if (!modalRow) return;

    const commissionPercent = parseDecimal(form.commissionPercent, -1);
    const deductions = parseDecimal(form.deductions, 0);
    const bonusAmount = parseDecimal(form.bonusAmount, 0);

    if (commissionPercent < 0 || commissionPercent > 100) {
      toast.error('Commission percentage must be between 0 and 100.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        commissionPercent,
        deductions: Math.max(0, deductions),
        bonusAmount: Math.max(0, bonusAmount),
        paymentMethod: form.paymentMethod,
        paymentReference: form.paymentReference.trim(),
        notes: form.notes.trim(),
      };

      if (modalRow.settlement) {
        const res = await apiRequest(`/admin/settlements/${modalRow.settlement.id}`, {
          method: 'PATCH',
          body: payload,
        });
        toast.success(res.message || 'Settlement updated.');
      } else {
        const res = await apiRequest('/admin/settlements', {
          method: 'POST',
          body: {
            driverId: modalRow.driverId,
            settlementDate: selectedDate,
            ...payload,
          },
        });
        toast.success(res.message || 'Settlement completed.');
      }

      setModalRow(null);
      await loadSettlements({ silent: true });
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const modalGross = modalRow?.settlement
    ? Number(modalRow.settlement.grossRevenue || 0)
    : Number(modalRow?.grossRevenue || 0);
  const previewCommissionPct = Math.min(100, Math.max(0, parseDecimal(form.commissionPercent, 0)));
  const previewDeductions = Math.max(0, parseDecimal(form.deductions, 0));
  const previewBonus = Math.max(0, parseDecimal(form.bonusAmount, 0));
  const previewCommissionAmt = roundMoney((modalGross * previewCommissionPct) / 100);
  const previewNetPayout = roundMoney(
    Math.max(0, modalGross - previewCommissionAmt - previewDeductions + previewBonus)
  );

  return (
    <div className="mt-4 space-y-4">
      {/* Header Controls */}
      <div className="rounded-sm border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-rose-600" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Daily Driver Settlements & Commissions
              </h2>
              <p className="text-xs text-slate-500">
                Review each driver&apos;s daily completed ride revenue and settle payouts with custom
                commission percentages.
              </p>
            </div>
          </div>

          <div className="w-full sm:w-44">
            <PinkDatePicker
              label="Settlement Date"
              value={selectedDate}
              onChange={(iso) => {
                if (iso) setSelectedDate(iso);
              }}
            />
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="mt-4 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:grid-cols-3 xl:grid-cols-5">
          <div className="rounded-sm border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-medium text-slate-500">Day Revenue</p>
            <p className="mt-0.5 text-lg font-semibold text-slate-900">
              {formatCurrency(summary.totalDailyRevenue || 0)}
            </p>
            <p className="text-[11px] text-slate-500">{summary.totalRides || 0} completed rides</p>
          </div>
          <div className="rounded-sm border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-medium text-slate-500">Drivers w/ Revenue</p>
            <p className="mt-0.5 text-lg font-semibold text-slate-900">
              {summary.driversWithRevenue || 0}
            </p>
            <p className="text-[11px] text-slate-500">{dailyRows.length} total drivers</p>
          </div>
          <div className="rounded-sm border border-amber-200 bg-amber-50/50 p-3">
            <p className="text-[11px] font-medium text-amber-800">Pending Settlements</p>
            <p className="mt-0.5 text-lg font-semibold text-amber-800">
              {summary.pendingSettlements || 0}
            </p>
            <p className="text-[11px] text-amber-700">{summary.settledCount || 0} settled today</p>
          </div>
          <div className="rounded-sm border border-rose-200 bg-[#fff5f7] p-3">
            <p className="text-[11px] font-medium text-rose-700">Total Commission</p>
            <p className="mt-0.5 text-lg font-semibold text-rose-700">
              {formatCurrency(summary.totalCommission || 0)}
            </p>
          </div>
          <div className="rounded-sm border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="text-[11px] font-medium text-emerald-800">Total Net Payout</p>
            <p className="mt-0.5 text-lg font-semibold text-emerald-800">
              {formatCurrency(summary.totalNetPayout || 0)}
            </p>
          </div>
        </div>
      </div>

      {/* Daily Driver Revenue Table */}
      <div className="rounded-sm border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            Driver Revenue Table ({isoToDisplayDate(selectedDate) || selectedDate})
          </h3>
          <span className="text-[11px] text-slate-500">
            Settle button is enabled only when day revenue is greater than ₹0.
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#ffb7c5]" />
            Loading driver revenues...
          </div>
        ) : dailyRows.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">No drivers found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Driver</th>
                  <th className="px-3 py-2.5">Financial Details</th>
                  <th className="px-3 py-2.5">Rides</th>
                  <th className="px-3 py-2.5">Day Revenue</th>
                  <th className="px-3 py-2.5">Commission</th>
                  <th className="px-3 py-2.5">Net Payout</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {dailyRows.map((row) => {
                  const fd = row.financialDetails;
                  const hasRevenue = Number(row.grossRevenue || 0) > 0;
                  const settled = Boolean(row.settlement);
                  return (
                    <tr key={row.driverId} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-slate-900">{row.fullName}</p>
                        <p className="text-[11px] text-slate-500">{row.phone}</p>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {fd?.isConfigured ? (
                          <div className="space-y-0.5 text-[11px]">
                            {fd.upiId && <p className="font-mono text-slate-800">UPI: {fd.upiId}</p>}
                            {fd.bankAccountNumber && (
                              <p className="font-mono text-slate-500">
                                A/C: {fd.bankAccountNumber} ({fd.bankIfscCode})
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-amber-700">Not added by driver</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">{row.completedRidesCount}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-slate-900">
                        {formatCurrency(row.grossRevenue)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-rose-700">
                        {settled
                          ? `${row.settlement.commissionPercent}% (${formatCurrency(
                              row.settlement.commissionAmount
                            )})`
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-emerald-800">
                        {settled ? formatCurrency(row.settlement.netPayout) : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        {settled ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openInvoiceFromDailyRow(row)}
                              className="inline-flex items-center gap-1 rounded-sm bg-[#ffb7c5] px-2.5 py-1.5 text-xs font-medium text-slate-900 transition hover:bg-[#ffa0b3]"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Invoice
                            </button>
                            <button
                              type="button"
                              onClick={() => openSettleModal(row)}
                              className="inline-flex items-center gap-1 rounded-sm border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!hasRevenue}
                            onClick={() => openSettleModal(row)}
                            title={
                              hasRevenue
                                ? 'Settle driver revenue for this day'
                                : 'Settlement disabled because revenue is ₹0'
                            }
                            className={
                              hasRevenue
                                ? 'inline-flex items-center gap-1 rounded-sm bg-[#ffb7c5] px-3 py-1.5 text-xs font-medium text-slate-900 transition hover:bg-[#ffa0b3]'
                                : 'inline-flex cursor-not-allowed items-center gap-1 rounded-sm border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-400 opacity-60'
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Settle
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Settlement History Table */}
      <div className="rounded-sm border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <Banknote className="h-4 w-4 text-rose-600" />
          <h3 className="text-sm font-semibold text-slate-900">Settlement History</h3>
        </div>

        {history.length === 0 ? (
          <div className="rounded-sm border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
            No settlements have been completed yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Driver</th>
                  <th className="px-3 py-2.5">Rides</th>
                  <th className="px-3 py-2.5">Gross</th>
                  <th className="px-3 py-2.5">Commission</th>
                  <th className="px-3 py-2.5">Deductions</th>
                  <th className="px-3 py-2.5">Bonus</th>
                  <th className="px-3 py-2.5">Net Payout</th>
                  <th className="px-3 py-2.5">Method / Ref</th>
                  <th className="px-3 py-2.5">Settled At</th>
                  <th className="px-3 py-2.5 text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {history.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900">
                      {isoToDisplayDate(s.settlementDate) || s.settlementDate}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-slate-900">{s.driverName}</p>
                      <p className="text-[11px] text-slate-500">{s.driverPhone}</p>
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
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                      {formatDateTime(s.settledAt)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openInvoiceFromHistory(s)}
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

      {/* Create / Edit Settlement Modal */}
      <Modal
        open={Boolean(modalRow)}
        onClose={() => setModalRow(null)}
        title={
          modalRow?.settlement
            ? `Update Settlement — ${modalRow.fullName}`
            : `Settle Driver Revenue — ${modalRow?.fullName || ''}`
        }
        subtitle={`Date: ${isoToDisplayDate(selectedDate) || selectedDate} · Completed Rides: ${
          modalRow?.settlement?.completedRidesCount ?? modalRow?.completedRidesCount ?? 0
        }`}
        size="lg"
      >
        {modalRow && (
          <form onSubmit={handleSubmitSettlement} className="space-y-4">
            {/* Driver Financial Details Summary */}
            <div className="rounded-sm border border-slate-200 bg-slate-50 p-3 text-xs">
              <p className="font-semibold text-slate-800">Driver Financial Details</p>
              {modalRow.financialDetails?.isConfigured ? (
                <div className="mt-1.5 grid gap-1 sm:grid-cols-2 text-slate-600">
                  {modalRow.financialDetails.bankAccountName && (
                    <p>Holder: {modalRow.financialDetails.bankAccountName}</p>
                  )}
                  {modalRow.financialDetails.upiId && (
                    <p className="font-mono text-slate-900">
                      UPI: {modalRow.financialDetails.upiId}
                    </p>
                  )}
                  {modalRow.financialDetails.bankName && (
                    <p>Bank: {modalRow.financialDetails.bankName}</p>
                  )}
                  {modalRow.financialDetails.bankAccountNumber && (
                    <p className="font-mono text-slate-900">
                      A/C: {modalRow.financialDetails.bankAccountNumber} (
                      {modalRow.financialDetails.bankIfscCode})
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-1 text-amber-700">
                  Driver has not added bank/UPI details yet. You can still record a cash or manual
                  settlement.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <PinkInput
                label="Commission (%)"
                numericMode="decimal"
                required
                placeholder="10"
                value={form.commissionPercent}
                onChange={(e) => setForm((f) => ({ ...f, commissionPercent: e.target.value }))}
              />
              <PinkInput
                label="Deductions (₹)"
                numericMode="decimal"
                placeholder="0"
                value={form.deductions}
                onChange={(e) => setForm((f) => ({ ...f, deductions: e.target.value }))}
              />
              <PinkInput
                label="Bonus / Incentive (₹)"
                numericMode="decimal"
                placeholder="0"
                value={form.bonusAmount}
                onChange={(e) => setForm((f) => ({ ...f, bonusAmount: e.target.value }))}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Payment Method
                </label>
                <select
                  value={form.paymentMethod}
                  onChange={(e) => setForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                  className="w-full rounded-sm border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#ffb7c5]"
                >
                  <option value="upi">UPI</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cash">Cash</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <PinkInput
                label="Payment Reference / UTR"
                placeholder="e.g. UTR123456789"
                value={form.paymentReference}
                onChange={(e) => setForm((f) => ({ ...f, paymentReference: e.target.value }))}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Notes</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Optional settlement remarks..."
                className="w-full rounded-sm border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#ffb7c5]"
              />
            </div>

            {/* Live Calculation Breakdown */}
            <div className="rounded-sm border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs">
              <div className="flex justify-between py-0.5 text-slate-700">
                <span>Gross Day Revenue</span>
                <span className="font-medium">{formatCurrency(modalGross)}</span>
              </div>
              <div className="flex justify-between py-0.5 text-rose-700">
                <span>Platform Commission ({previewCommissionPct}%)</span>
                <span>- {formatCurrency(previewCommissionAmt)}</span>
              </div>
              <div className="flex justify-between py-0.5 text-slate-600">
                <span>Deductions</span>
                <span>- {formatCurrency(previewDeductions)}</span>
              </div>
              <div className="flex justify-between py-0.5 text-emerald-700">
                <span>Bonus / Incentive</span>
                <span>+ {formatCurrency(previewBonus)}</span>
              </div>
              <div className="mt-2 flex justify-between border-t border-emerald-200 pt-2 text-sm font-semibold text-emerald-900">
                <span>Net Driver Payout</span>
                <span>{formatCurrency(previewNetPayout)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalRow(null)}
                className="rounded-sm border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-sm bg-[#ffb7c5] px-4 py-2 text-xs font-medium text-slate-900 transition hover:bg-[#ffa0b3] disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {modalRow.settlement ? 'Save Changes' : 'Confirm Settlement'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <SettlementInvoiceModal invoice={invoiceData} onClose={() => setInvoiceData(null)} />
    </div>
  );
}
