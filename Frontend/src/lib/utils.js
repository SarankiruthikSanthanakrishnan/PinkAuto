export const DEFAULT_LOCATION = Object.freeze({
  label: 'Srirangam, Tiruchirappalli',
  lat: 10.8551067,
  lng: 78.6717481,
});

export function getRoleHomePath(userType) {
  if (userType === 'admin') return '/admin';
  if (userType === 'driver') return '/driver';
  return '/passenger';
}

export function formatCurrency(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AUTO_PRICING = Object.freeze({
  label: 'Pink Auto',
  base: 30,
  perKm: 15,
  min: 40,
  coPassengerFee: 0,
  maxCoPassengers: 2,
  desc: 'Verified women-driven auto • up to 3 riders total',
});

export function estimateDistanceKm(lat1, lng1, lat2, lng2) {
  const nums = [lat1, lng1, lat2, lng2].map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return 0;
  const [aLat, aLng, bLat, bLng] = nums;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((6371 * c).toFixed(2));
}

export function estimateAutoFare(distanceKm, fareConfig = null, coPassengerCount = 0) {
  const base = Number(fareConfig?.baseFare ?? AUTO_PRICING.base);
  const perKm = Number(fareConfig?.perKmFare ?? AUTO_PRICING.perKm);
  const min = Number(fareConfig?.minFare ?? AUTO_PRICING.min);
  const coFee = Number(fareConfig?.coPassengerFee ?? AUTO_PRICING.coPassengerFee);
  const raw = base + Number(distanceKm || 0) * perKm;
  const total = Math.max(min, raw) + Math.max(0, Number(coPassengerCount) || 0) * coFee;
  return Number(total.toFixed(2));
}

export function formatRiderSummary(coPassengerCount = 0) {
  const extra = Number(coPassengerCount) || 0;
  if (extra === 0) return 'Solo rider (1 seat)';
  if (extra === 1) return 'You + 1 co-passenger (2 seats)';
  return `You + ${extra} co-passengers (${extra + 1} seats)`;
}

export function formatOfferBadge(offer) {
  if (!offer) return '';
  if (offer.discountType === 'percentage') {
    const cap = offer.maxDiscount ? ` (up to ₹${Number(offer.maxDiscount).toFixed(0)})` : '';
    return `${Number(offer.discountValue)}% OFF${cap}`;
  }
  return `₹${Number(offer.discountValue)} OFF`;
}

export const QUICK_LOCATIONS = [
  { label: 'Srirangam, Tiruchirappalli', lat: 10.8551067, lng: 78.6717481 },
  { label: 'No. 1 Tollgate, Trichy', lat: 10.8693, lng: 78.7056 },
  { label: 'Chathiram Bus Stand, Trichy', lat: 10.8305, lng: 78.6939 },
  { label: 'Central Bus Stand, Trichy', lat: 10.7959, lng: 78.6852 },
  { label: 'Thillai Nagar, Trichy', lat: 10.8245, lng: 78.6813 },
  { label: 'Trichy Junction', lat: 10.7936, lng: 78.6841 },
];

const PLUS_CODE_PREFIX_RE = /^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,4}\s*,?\s*/i;

export function formatCleanAddress(address) {
  if (!address || typeof address !== 'string') return '—';
  const cleaned = address
    .trim()
    .replace(PLUS_CODE_PREFIX_RE, '')
    .replace(/,\s*India\s*$/i, '')
    .replace(/^,\s*/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || address.trim();
}

export function splitAddressLines(address) {
  const clean = formatCleanAddress(address);
  if (clean === '—') return ['—'];
  const parts = clean
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 2) return [parts.join(', ')];
  if (parts.length === 3) return [parts[0], parts[1], parts[2]];
  // Group cleanly into Address 1, Address 2, Address 3
  return [parts[0], parts[1], parts.slice(2).join(', ')];
}

export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}
