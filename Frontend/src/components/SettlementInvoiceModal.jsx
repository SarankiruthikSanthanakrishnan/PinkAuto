import { Printer } from 'lucide-react';
import { isoToDisplayDate } from '../lib/parsers.js';
import { formatCurrency, formatDateTime } from '../lib/utils.js';
import { Modal } from './Modal.jsx';
import { StatusBadge } from './StatusBadge.jsx';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildInvoiceNumber(settlement) {
  if (!settlement) return 'INV-SET-DRAFT';
  const datePart = String(settlement.settlementDate || '').replace(/-/g, '') || '00000000';
  const idPart = String(settlement.id || 0).padStart(4, '0');
  return `INV-SET-${datePart}-${idPart}`;
}

function openPrintableInvoice(invoice) {
  const win = window.open('', '_blank', 'width=860,height=920');
  if (!win) return;

  const invNo = buildInvoiceNumber(invoice);
  const fd = invoice.financialDetails || {};
  const displayDate = isoToDisplayDate(invoice.settlementDate) || invoice.settlementDate;
  const settledAtDisplay = invoice.settledAt ? formatDateTime(invoice.settledAt) : '—';
  const methodLabel = String(invoice.paymentMethod || 'upi').replace(/_/g, ' ').toUpperCase();

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(invNo)} - PinkPath Settlement Invoice</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Inter, system-ui, -apple-system, sans-serif; margin: 0; padding: 32px; color: #0f172a; background: #fff; }
    .sheet { max-width: 760px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 4px; overflow: hidden; }
    .topbar { background: #ffb7c5; padding: 20px 28px; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .brand { font-size: 20px; font-weight: 700; margin: 0; color: #0f172a; }
    .sub { font-size: 12px; color: #334155; margin: 4px 0 0; }
    .inv-meta { text-align: right; }
    .inv-title { font-size: 13px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; margin: 0; }
    .inv-no { font-family: monospace; font-size: 14px; font-weight: 600; margin: 4px 0 0; }
    .body { padding: 24px 28px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 3px; font-size: 11px; font-weight: 600; text-transform: uppercase; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; margin-top: 6px; }
    .grid { display: flex; justify-content: space-between; gap: 24px; border-bottom: 1px solid #e2e8f0; padding-bottom: 18px; margin-bottom: 18px; }
    .col { flex: 1; font-size: 12px; line-height: 1.55; color: #475569; }
    .col h4 { margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; }
    .col strong { color: #0f172a; font-size: 13px; display: block; margin-bottom: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
    th { background: #f8fafc; color: #475569; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; text-align: left; padding: 10px 12px; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; }
    td { padding: 11px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
    .right { text-align: right; white-space: nowrap; }
    .deduct { color: #be123c; }
    .bonus { color: #047857; }
    .total-row td { background: #ecfdf5; font-size: 15px; font-weight: 700; color: #065f46; border-top: 2px solid #a7f3d0; border-bottom: 1px solid #a7f3d0; }
    .paybox { margin-top: 20px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 14px 16px; font-size: 12px; color: #475569; display: grid; grid-template-columns: 1fr 1fr; gap: 8px 20px; }
    .paybox span.lbl { color: #64748b; display: block; font-size: 11px; text-transform: uppercase; }
    .paybox strong { color: #0f172a; font-weight: 600; }
    .notes { margin-top: 14px; font-size: 12px; color: #475569; }
    .footer { border-top: 1px solid #e2e8f0; padding: 14px 28px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
    @media print { body { padding: 0; } .sheet { border: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="topbar">
      <div>
        <p class="brand">PinkPath</p>
        <p class="sub">Women-Only Auto Service · Driver Settlement Invoice</p>
      </div>
      <div class="inv-meta">
        <p class="inv-title">Settlement Invoice</p>
        <p class="inv-no">${escapeHtml(invNo)}</p>
        <span class="badge">${escapeHtml(invoice.status || 'settled')}</span>
      </div>
    </div>

    <div class="body">
      <div class="grid">
        <div class="col">
          <h4>Issued By</h4>
          <strong>PinkPath Operations</strong>
          <div>Women-Only Pink Auto Platform</div>
          <div>Settlement Date: ${escapeHtml(displayDate)}</div>
          <div>Settled At: ${escapeHtml(settledAtDisplay)}</div>
        </div>
        <div class="col">
          <h4>Pay To (Driver)</h4>
          <strong>${escapeHtml(invoice.driverName || 'Driver')}</strong>
          ${invoice.driverPhone ? `<div>Phone: ${escapeHtml(invoice.driverPhone)}</div>` : ''}
          ${invoice.driverEmail ? `<div>Email: ${escapeHtml(invoice.driverEmail)}</div>` : ''}
          ${fd.upiId ? `<div>UPI: <code>${escapeHtml(fd.upiId)}</code></div>` : ''}
          ${
            fd.bankAccountNumber
              ? `<div>Bank: ${escapeHtml(fd.bankName || '—')} · A/C: ${escapeHtml(
                  fd.bankAccountNumber
                )}${fd.bankIfscCode ? ` (${escapeHtml(fd.bankIfscCode)})` : ''}</div>`
              : ''
          }
          ${fd.bankAccountName ? `<div>A/C Holder: ${escapeHtml(fd.bankAccountName)}</div>` : ''}
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Description</th>
            <th class="right">Details</th>
            <th class="right">Amount (INR)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Completed Auto Rides Revenue</strong><div style="font-size:11px;color:#64748b;">Service date: ${escapeHtml(
              displayDate
            )}</div></td>
            <td class="right">${escapeHtml(invoice.completedRidesCount ?? 0)} ride(s)</td>
            <td class="right">${escapeHtml(formatCurrency(invoice.grossRevenue))}</td>
          </tr>
          <tr>
            <td>Less: Platform Commission</td>
            <td class="right">${escapeHtml(invoice.commissionPercent ?? 0)}%</td>
            <td class="right deduct">- ${escapeHtml(formatCurrency(invoice.commissionAmount))}</td>
          </tr>
          <tr>
            <td>Less: Deductions / Adjustments</td>
            <td class="right">—</td>
            <td class="right deduct">- ${escapeHtml(formatCurrency(invoice.deductions ?? 0))}</td>
          </tr>
          <tr>
            <td>Add: Bonus / Incentive</td>
            <td class="right">—</td>
            <td class="right bonus">+ ${escapeHtml(formatCurrency(invoice.bonusAmount ?? 0))}</td>
          </tr>
          <tr class="total-row">
            <td colspan="2">Net Driver Payout</td>
            <td class="right">${escapeHtml(formatCurrency(invoice.netPayout))}</td>
          </tr>
        </tbody>
      </table>

      <div class="paybox">
        <div><span class="lbl">Payment Method</span><strong>${escapeHtml(methodLabel)}</strong></div>
        <div><span class="lbl">Reference / UTR</span><strong>${escapeHtml(
          invoice.paymentReference || '—'
        )}</strong></div>
        <div><span class="lbl">Settled By</span><strong>${escapeHtml(
          invoice.settledByName || 'Admin'
        )}</strong></div>
        <div><span class="lbl">Settlement Status</span><strong>${escapeHtml(
          String(invoice.status || 'settled').toUpperCase()
        )}</strong></div>
      </div>

      ${
        invoice.notes
          ? `<div class="notes"><strong>Notes:</strong> ${escapeHtml(invoice.notes)}</div>`
          : ''
      }
    </div>

    <div class="footer">
      <span>This is a computer-generated settlement invoice from PinkPath.</span>
      <span>${escapeHtml(invNo)}</span>
    </div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function SettlementInvoiceModal({ invoice, onClose }) {
  if (!invoice) return null;

  const invNo = buildInvoiceNumber(invoice);
  const fd = invoice.financialDetails || {};
  const displayDate = isoToDisplayDate(invoice.settlementDate) || invoice.settlementDate;

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title="Settlement Invoice"
      subtitle={`${invNo} · ${displayDate}`}
      size="lg"
    >
      <div className="space-y-4">
        <div className="overflow-hidden rounded-sm border border-slate-200 bg-white">
          {/* Invoice Brand Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 bg-[#ffb7c5] px-5 py-4">
            <div>
              <p className="text-base font-semibold tracking-tight text-slate-900">
                Pink<span className="text-rose-700">Path</span>
              </p>
              <p className="text-xs text-slate-700">
                Women-Only Auto Service · Driver Payout Statement
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-700">
                Settlement Invoice
              </p>
              <p className="font-mono text-xs font-semibold text-slate-900">{invNo}</p>
              <div className="mt-1">
                <StatusBadge status={invoice.status || 'settled'} />
              </div>
            </div>
          </div>

          {/* Parties */}
          <div className="grid gap-4 border-b border-slate-200 px-5 py-4 text-xs sm:grid-cols-2">
            <div className="space-y-1 text-slate-600">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Issued By
              </p>
              <p className="text-sm font-semibold text-slate-900">PinkPath Operations</p>
              <p>Settlement Date: {displayDate}</p>
              <p>Settled At: {invoice.settledAt ? formatDateTime(invoice.settledAt) : '—'}</p>
            </div>

            <div className="space-y-1 text-slate-600">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Pay To (Driver)
              </p>
              <p className="text-sm font-semibold text-slate-900">
                {invoice.driverName || 'Driver'}
              </p>
              {invoice.driverPhone && <p>Phone: {invoice.driverPhone}</p>}
              {invoice.driverEmail && <p>Email: {invoice.driverEmail}</p>}
              {fd.upiId && (
                <p className="font-mono text-slate-800">UPI: {fd.upiId}</p>
              )}
              {fd.bankAccountNumber && (
                <p className="font-mono text-slate-700">
                  A/C: {fd.bankAccountNumber}
                  {fd.bankIfscCode ? ` (${fd.bankIfscCode})` : ''}
                </p>
              )}
              {fd.bankName && <p>Bank: {fd.bankName}</p>}
              {fd.bankAccountName && <p>Holder: {fd.bankAccountName}</p>}
            </div>
          </div>

          {/* Itemized Breakdown */}
          <div className="px-5 py-4">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Description</th>
                    <th className="px-3 py-2 text-right">Qty / Rate</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-3 py-2.5 font-medium text-slate-900">
                      Completed Auto Rides Revenue
                      <span className="block text-[11px] font-normal text-slate-500">
                        Service Date: {displayDate}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-600">
                      {invoice.completedRidesCount ?? 0} ride(s)
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium text-slate-900">
                      {formatCurrency(invoice.grossRevenue)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 text-slate-700">Less: Platform Commission</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-600">
                      {invoice.commissionPercent ?? 0}%
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-rose-700">
                      - {formatCurrency(invoice.commissionAmount)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 text-slate-700">Less: Deductions / Adjustments</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-400">—</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-rose-700">
                      - {formatCurrency(invoice.deductions ?? 0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 text-slate-700">Add: Bonus / Incentive</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-400">—</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-emerald-700">
                      + {formatCurrency(invoice.bonusAmount ?? 0)}
                    </td>
                  </tr>
                  <tr className="bg-emerald-50/70">
                    <td
                      colSpan={2}
                      className="px-3 py-3 text-sm font-semibold text-emerald-900"
                    >
                      Net Driver Payout
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-sm font-semibold text-emerald-900">
                      {formatCurrency(invoice.netPayout)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Payment Metadata */}
            <div className="mt-4 grid gap-3 rounded-sm border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                  Payment Method
                </p>
                <p className="mt-0.5 font-medium uppercase text-slate-900">
                  {String(invoice.paymentMethod || 'upi').replace(/_/g, ' ')}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                  Reference / UTR
                </p>
                <p className="mt-0.5 font-mono font-medium text-slate-900">
                  {invoice.paymentReference || '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                  Settled By
                </p>
                <p className="mt-0.5 font-medium text-slate-900">
                  {invoice.settledByName || 'Admin'}
                </p>
              </div>
            </div>

            {invoice.notes && (
              <p className="mt-3 rounded-sm bg-slate-50 px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200">
                <span className="font-semibold text-slate-800">Notes:</span> {invoice.notes}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-[11px] text-slate-500">
            <span>Computer-generated settlement invoice</span>
            <span className="font-mono">{invNo}</span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => openPrintableInvoice(invoice)}
            className="inline-flex items-center gap-1.5 rounded-sm bg-[#ffb7c5] px-4 py-2 text-xs font-medium text-slate-900 transition hover:bg-[#ffa0b3]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Download PDF
          </button>
        </div>
      </div>
    </Modal>
  );
}
