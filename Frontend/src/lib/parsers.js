export function sanitizeNumericText(raw, mode = 'decimal') {
  const str = String(raw ?? '');
  if (mode === 'integer') {
    return str.replace(/[^0-9]/g, '');
  }
  if (mode === 'signedDecimal') {
    let cleaned = str.replace(/[^0-9.-]/g, '');
    const negative = cleaned.startsWith('-');
    cleaned = cleaned.replace(/-/g, '');
    const parts = cleaned.split('.');
    if (parts.length > 2) {
      cleaned = `${parts[0]}.${parts.slice(1).join('')}`;
    }
    return negative ? `-${cleaned}` : cleaned;
  }
  // default: unsigned decimal
  let cleaned = str.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length > 2) {
    cleaned = `${parts[0]}.${parts.slice(1).join('')}`;
  }
  return cleaned;
}

export function parseDecimal(value, fallback = 0) {
  const cleaned = String(value ?? '').replace(/,/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '.') return fallback;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : fallback;
}

export function parseOptionalDecimal(value) {
  const cleaned = String(value ?? '').replace(/,/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function parseInteger(value, fallback = 0) {
  const cleaned = String(value ?? '').replace(/,/g, '').trim();
  if (!cleaned || cleaned === '-') return fallback;
  const num = Number.parseInt(cleaned, 10);
  return Number.isFinite(num) ? num : fallback;
}

export function parseOptionalInteger(value) {
  const cleaned = String(value ?? '').replace(/,/g, '').trim();
  if (!cleaned || cleaned === '-') return null;
  const num = Number.parseInt(cleaned, 10);
  return Number.isFinite(num) ? num : null;
}

function pad2(num) {
  return String(num).padStart(2, '0');
}

export function isoToDisplayDate(iso) {
  if (!iso || typeof iso !== 'string') return '';
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function displayToIsoDate(display) {
  if (!display || typeof display !== 'string') return null;
  const match = display.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;

  const day = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const year = Number.parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }

  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null;
  }

  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function dateToIso(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatDateInputMask(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}
