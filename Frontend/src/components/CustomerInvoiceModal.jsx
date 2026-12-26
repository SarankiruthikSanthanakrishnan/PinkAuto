import { Printer } from 'lucide-react';
import { formatCurrency, formatDateTime, formatRiderSummary } from '../lib/utils.js';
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

function openPrintableCustomerInvoice(invoice) {
  const win = window.open('', '_blank', 'width=860,height=920');
  if (!win) return;

  const issuedDisplay = invoice.issuedAt ? formatDateTime(invoice.issuedAt) : '—';
  const completedDisplay = invoice.completedAt ? formatDateTime(invoice.completedAt) : issuedDisplay;
  const methodLabel = String(invoice.paymentMethod || 'cash').replace(/_/g, ' ').toUpperCase();
  const statusLabel = String(invoice.paymentStatus || 'pending').toUpperCase();
  const vehicleLine = invoice.vehicle
    ? `${invoice.vehicle.color} ${invoice.vehicle.make} ${invoice.vehicle.model} (${invoice.vehicle.registrationNumber})`
    : 'Pink Auto';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(invoice.invoiceNumber)} - PinkPath Ride Invoice</title>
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
    .grid { display: flex; justify-content: space-between; gap: 24px; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 16px; }
    .col { flex: 1; font-size: 12px; line-height: 1.55; color: #475569; }
    .col h4 { margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; }
    .col strong { color: #0f172a; font-size: 13px; display: block; margin-bottom: 2px; }
    .route { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 12px 16px; margin-bottom: 16px; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
    th { background: #f8fafc; color: #475569; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; text-align: left; padding: 10px 12px; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; }
    td { padding: 10px 12px; border-bottom: 1px solid #f1f5f9; }
    .right { text-align: right; white-space: nowrap; }
    .deduct { color: #047857; }
    .total-row td { background: #fff5f7; font-size: 15px; font-weight: 700; color: #0f172a; border-top: 2px solid #ffb7c5; border-bottom: 1px solid #ffb7c5; }
    .paybox { margin-top: 18px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 12px 16px; font-size: 12px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .paybox span { color: #64748b; display: block; font-size: 11px; text-transform: uppercase; }
    .footer { border-top: 1px solid #e2e8f0; padding: 14px 28px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
    @media print { body { padding: 0; } .sheet { border: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="topbar">
      <div>
        <p class="brand">PinkPath</p>
        <p class="sub">Women-Only Auto Service · Customer Ride Invoice</p>
      </div>
      <div class="inv-meta">
        <p class="inv-title">Tax / Fare Invoice</p>
        <p class="inv-no">${escapeHtml(invoice.invoiceNumber)}</p>
        <p class="sub">Ride: ${escapeHtml(invoice.rideCode || `#${invoice.rideId}`)}</p>
      </div>
    </div>

    <div class="body">
      <div class="grid">
        <div class="col">
          <h4>Billed To (Passenger)</h4>
          <strong>${escapeHtml(invoice.passenger?.fullName || 'Passenger')}</strong>
          ${invoice.passenger?.phone ? `<div>Phone: ${escapeHtml(invoice.passenger.phone)}</div>` : ''}
          ${invoice.passenger?.email ? `<div>Email: ${escapeHtml(invoice.passenger.email)}</div>` : ''}
          <div>Riders: ${escapeHtml(formatRiderSummary(invoice.coPassengerCount))}</div>
        </div>
        <div class="col">
          <h4>Ride Operated By</h4>
          <strong>${escapeHtml(invoice.driver?.fullName || 'PinkPath Driver')}</strong>
          ${invoice.driver?.phone ? `<div>Phone: ${escapeHtml(invoice.driver.phone)}</div>` : ''}
          <div>Vehicle: ${escapeHtml(vehicleLine)}</div>
          <div>Completed: ${escapeHtml(completedDisplay)}</div>
        </div>
      </div>

      <div class="route">
        <div><strong>Pickup:</strong> ${escapeHtml(invoice.pickupAddress || '—')}</div>
        <div style="margin-top:4px;"><strong>Drop:</strong> ${escapeHtml(invoice.dropoffAddress || '—')}</div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Fare Component (Admin Fare Config)</th>
            <th class="right">Rate / Qty</th>
            <th class="right">Amount (INR)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Base Auto Fare</td>
            <td class="right">Fixed</td>
            <td class="right">${escapeHtml(formatCurrency(invoice.baseFare))}</td>
          </tr>
          <tr>
            <td>Distance Fare</td>
            <td class="right">${escapeHtml(invoice.distanceKm)} km × ${escapeHtml(formatCurrency(invoice.perKmFare))}/km</td>
            <td class="right">${escapeHtml(formatCurrency(invoice.distanceFare))}</td>
          </tr>
          ${
            invoice.minFareApplied
              ? `<tr><td>Minimum Fare Adjustment</td><td class="right">Min floor applied</td><td class="right">Adjusted</td></tr>`
              : ''
          }
          <tr>
            <td>Co-Passenger Fee</td>
            <td class="right">${escapeHtml(invoice.coPassengerCount)} × ${escapeHtml(formatCurrency(invoice.coPassengerFeeRate))}</td>
            <td class="right">${escapeHtml(formatCurrency(invoice.coPassengerFeeTotal))}</td>
          </tr>
          <tr>
            <td><strong>Subtotal Fare</strong></td>
            <td class="right">—</td>
            <td class="right"><strong>${escapeHtml(formatCurrency(invoice.subtotalFare))}</strong></td>
          </tr>
          ${
            Number(invoice.discountAmount || 0) > 0
              ? `<tr>
                  <td>Festival Offer Discount${invoice.appliedOfferCode ? ` (${escapeHtml(invoice.appliedOfferCode)})` : ''}</td>
                  <td class="right">Promo</td>
                  <td class="right deduct">- ${escapeHtml(formatCurrency(invoice.discountAmount))}</td>
                </tr>`
              : ''
          }
          <tr class="total-row">
            <td colspan="2">Total Ride Fare / Invoice Value</td>
            <td class="right">${escapeHtml(formatCurrency(invoice.totalAmount))}</td>
          </tr>
        </tbody>
      </table>

      <div class="paybox">
        <div><span>Payment Method</span><strong>${escapeHtml(methodLabel)}</strong></div>
        <div><span>Payment Status</span><strong>${escapeHtml(statusLabel)}</strong></div>
        <div><span>Issued At</span><strong>${escapeHtml(issuedDisplay)}</strong></div>
      </div>
    </div>

    <div class="footer">
      <span>Auto-generated by PinkPath based on active admin fare configuration.</span>
      <span>${escapeHtml(invoice.invoiceNumber)}</span>
    </div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function CustomerInvoiceModal({ invoice, onClose }) {
  if (!invoice) return null;

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title="Customer Ride Invoice"
      subtitle={`${invoice.invoiceNumber} · ${invoice.rideCode || `Ride #${invoice.rideId}`}`}
      size="lg"
    >
      <div className="space-y-4">
        <div className="overflow-hidden rounded-sm border border-slate-200 bg-white">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 bg-[#ffb7c5] px-5 py-4">
            <div>
              <p className="text-base font-semibold tracking-tight text-slate-900">
                Pink<span className="text-rose-700">Path</span>
              </p>
              <p className="text-xs text-slate-700">
                Women-Only Auto Service · Customer Invoice
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-700">
                Ride Invoice
              </p>
              <p className="font-mono text-xs font-semibold text-slate-900">
                {invoice.invoiceNumber}
              </p>
              <div className="mt-1">
                <StatusBadge
                  status={invoice.paymentStatus || 'pending'}
                  label={`Payment: ${invoice.paymentStatus || 'pending'}`}
                />
              </div>
            </div>
          </div>

          {/* Parties */}
          <div className="grid gap-4 border-b border-slate-200 px-5 py-4 text-xs sm:grid-cols-2">
            <div className="space-y-1 text-slate-600">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Billed To (Passenger)
              </p>
              <p className="text-sm font-semibold text-slate-900">
                {invoice.passenger?.fullName || 'Passenger'}
              </p>
              {invoice.passenger?.phone && <p>Phone: {invoice.passenger.phone}</p>}
              {invoice.passenger?.email && <p>Email: {invoice.passenger.email}</p>}
              <p>{formatRiderSummary(invoice.coPassengerCount)}</p>
            </div>

            <div className="space-y-1 text-slate-600">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Operated By (Driver & Auto)
              </p>
              <p className="text-sm font-semibold text-slate-900">
                {invoice.driver?.fullName || 'PinkPath Driver'}
              </p>
              {invoice.driver?.phone && <p>Phone: {invoice.driver.phone}</p>}
              {invoice.vehicle && (
                <p>
                  {invoice.vehicle.color} {invoice.vehicle.make} {invoice.vehicle.model} ·{' '}
                  <span className="font-mono font-medium text-slate-800">
                    {invoice.vehicle.registrationNumber}
                  </span>
                </p>
              )}
              <p>Completed: {invoice.completedAt ? formatDateTime(invoice.completedAt) : '—'}</p>
            </div>
          </div>

          {/* Route */}
          <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-700">
            <p>
              <span className="font-semibold text-slate-900">Pickup:</span>{' '}
              {invoice.pickupAddress || '—'}
            </p>
            <p className="mt-1">
              <span className="font-semibold text-slate-900">Drop:</span>{' '}
              {invoice.dropoffAddress || '—'}
            </p>
          </div>

          {/* Itemized Fare Table */}
          <div className="px-5 py-4">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Fare Component</th>
                    <th className="px-3 py-2 text-right">Rate / Qty</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-3 py-2.5 text-slate-800">Base Auto Fare</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-500">
                      Fixed
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium text-slate-900">
                      {formatCurrency(invoice.baseFare)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 text-slate-800">Distance Fare</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-500">
                      {invoice.distanceKm} km × {formatCurrency(invoice.perKmFare)}/km
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium text-slate-900">
                      {formatCurrency(invoice.distanceFare)}
                    </td>
                  </tr>
                  {invoice.minFareApplied && (
                    <tr>
                      <td className="px-3 py-2 text-amber-700">Minimum Fare Adjustment</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right text-amber-700">
                        Floor Applied
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right text-amber-700">
                        Included
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td className="px-3 py-2.5 text-slate-800">Co-Passenger Fee</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-500">
                      {invoice.coPassengerCount} × {formatCurrency(invoice.coPassengerFeeRate)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium text-slate-900">
                      {formatCurrency(invoice.coPassengerFeeTotal)}
                    </td>
                  </tr>
                  <tr className="bg-slate-50/60">
                    <td className="px-3 py-2.5 font-medium text-slate-900">Subtotal Fare</td>
                    <td className="px-3 py-2.5 text-right text-slate-400">—</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold text-slate-900">
                      {formatCurrency(invoice.subtotalFare)}
                    </td>
                  </tr>
                  {Number(invoice.discountAmount || 0) > 0 && (
                    <tr>
                      <td className="px-3 py-2.5 text-emerald-700">
                        Festival Offer Discount
                        {invoice.appliedOfferCode ? ` (${invoice.appliedOfferCode})` : ''}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right text-emerald-600">
                        Promo
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium text-emerald-700">
                        - {formatCurrency(invoice.discountAmount)}
                      </td>
                    </tr>
                  )}
                  <tr className="bg-[#fff5f7]">
                    <td colSpan={2} className="px-3 py-3 text-sm font-semibold text-slate-900">
                      Total Ride Fare / Invoice Value
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-sm font-semibold text-slate-900">
                      {formatCurrency(invoice.totalAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mt-4 grid gap-3 rounded-sm border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                  Payment Method
                </p>
                <p className="mt-0.5 font-medium uppercase text-slate-900">
                  {String(invoice.paymentMethod || 'cash').replace(/_/g, ' ')}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                  Ride Code
                </p>
                <p className="mt-0.5 font-mono font-medium text-slate-900">
                  {invoice.rideCode || `#${invoice.rideId}`}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                  Issued At
                </p>
                <p className="mt-0.5 font-medium text-slate-900">
                  {invoice.issuedAt ? formatDateTime(invoice.issuedAt) : '—'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-[11px] text-slate-500">
            <span>Auto-generated from PinkPath Admin Fare Config</span>
            <span className="font-mono">{invoice.invoiceNumber}</span>
          </div>
        </div>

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
            onClick={() => openPrintableCustomerInvoice(invoice)}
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
