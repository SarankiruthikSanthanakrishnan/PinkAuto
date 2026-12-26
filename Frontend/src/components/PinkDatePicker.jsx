import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '../lib/utils.js';
import {
  dateToIso,
  displayToIsoDate,
  formatDateInputMask,
  isoToDisplayDate,
} from '../lib/parsers.js';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/**
 * PinkPath custom date selector using dd/mm/yyyy display & typing format.
 * Emits and consumes ISO YYYY-MM-DD strings internally for seamless backend compatibility.
 */
export function PinkDatePicker({
  label,
  value = '',
  onChange,
  placeholder = 'dd/mm/yyyy',
  required = false,
  disabled = false,
  size = 'md',
  error,
  className = '',
  wrapperClassName = '',
}) {
  const containerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [textValue, setTextValue] = useState(() => isoToDisplayDate(value));
  const [syncedProp, setSyncedProp] = useState(value);

  // Keep typed display text synced when parent updates value externally
  if (value !== syncedProp) {
    setSyncedProp(value);
    setTextValue(isoToDisplayDate(value));
  }

  const parsedSelected = useMemo(() => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [y, m, d] = value.split('-').map(Number);
    return { year: y, month: m - 1, day: d };
  }, [value]);

  const [viewYear, setViewYear] = useState(() => parsedSelected?.year ?? new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => parsedSelected?.month ?? new Date().getMonth());

  useEffect(() => {
    if (!open) return undefined;
    const onDocClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const openCalendar = () => {
    if (disabled) return;
    if (parsedSelected) {
      setViewYear(parsedSelected.year);
      setViewMonth(parsedSelected.month);
    }
    setOpen((prev) => !prev);
  };

  const todayIso = useMemo(() => dateToIso(new Date()), []);

  const daysGrid = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];

    for (let i = 0; i < firstDayOfMonth; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDays; d += 1) {
      cells.push(d);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const selectDay = (day) => {
    const iso = dateToIso(new Date(viewYear, viewMonth, day));
    setSyncedProp(iso);
    setTextValue(isoToDisplayDate(iso));
    onChange?.(iso);
    setOpen(false);
  };

  const handleTextChange = (e) => {
    const masked = formatDateInputMask(e.target.value);
    setTextValue(masked);
    if (!masked) {
      setSyncedProp('');
      onChange?.('');
      return;
    }
    if (masked.length === 10) {
      const iso = displayToIsoDate(masked);
      if (iso) {
        setSyncedProp(iso);
        const [y, m] = iso.split('-').map(Number);
        setViewYear(y);
        setViewMonth(m - 1);
        onChange?.(iso);
      }
    }
  };

  const handleClear = () => {
    setSyncedProp('');
    setTextValue('');
    onChange?.('');
  };

  const handleToday = () => {
    const now = new Date();
    const iso = dateToIso(now);
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSyncedProp(iso);
    setTextValue(isoToDisplayDate(iso));
    onChange?.(iso);
    setOpen(false);
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const sizeClass = size === 'sm' ? 'py-1.5 text-xs' : 'py-2 text-sm';

  return (
    <div ref={containerRef} className={cn('relative w-full', wrapperClassName)}>
      {label && (
        <label className="mb-1 block text-xs font-medium text-slate-700">
          {label}
          {required && <span className="ml-0.5 text-rose-600">*</span>}
        </label>
      )}

      <div className="relative flex items-center">
        <input
          type="text"
          inputMode="numeric"
          required={required}
          disabled={disabled}
          value={textValue}
          onChange={handleTextChange}
          onFocus={() => !disabled && setOpen(true)}
          placeholder={placeholder}
          maxLength={10}
          autoComplete="off"
          className={cn(
            'w-full rounded-sm border bg-white pl-3 pr-14 font-mono text-slate-900 outline-none transition placeholder:font-sans placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50',
            error
              ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100'
              : 'border-slate-200 focus:border-rose-500 focus:ring-2 focus:ring-rose-100',
            sizeClass,
            className
          )}
        />

        <div className="absolute right-2 flex items-center gap-0.5">
          {textValue && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear date"
              className="rounded-sm p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={openCalendar}
            aria-label="Open calendar"
            className="rounded-sm p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
          >
            <Calendar className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {error && <p className="mt-1 text-[11px] font-medium text-rose-600">{error}</p>}

      {open && (
        <div className="absolute left-0 z-50 mt-1 w-64 rounded-sm border border-slate-200 bg-white p-3 shadow-lg">
          {/* Month / Year Header */}
          <div className="mb-2 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={prevMonth}
              className="rounded-sm border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <div className="flex items-center gap-1">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="rounded-sm border border-slate-200 bg-white px-1.5 py-0.5 text-xs font-medium text-slate-800 outline-none focus:border-rose-500"
              >
                {MONTHS.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name.slice(0, 3)}
                  </option>
                ))}
              </select>
              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="rounded-sm border border-slate-200 bg-white px-1.5 py-0.5 text-xs font-medium text-slate-800 outline-none focus:border-rose-500"
              >
                {Array.from({ length: 46 }, (_, i) => 1995 + i).map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={nextMonth}
              className="rounded-sm border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
              aria-label="Next month"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Weekday Row */}
          <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-medium text-slate-500">
            {WEEKDAYS.map((wd) => (
              <span key={wd} className="py-1">
                {wd}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {daysGrid.map((day, idx) => {
              if (!day) {
                return <span key={`empty-${idx}`} className="h-7" />;
              }
              const cellIso = dateToIso(new Date(viewYear, viewMonth, day));
              const isSelected = cellIso === value;
              const isToday = cellIso === todayIso;
              return (
                <button
                  key={cellIso}
                  type="button"
                  onClick={() => selectDay(day)}
                  className={cn(
                    'flex h-7 items-center justify-center rounded-sm text-xs font-medium transition',
                    isSelected
                      ? 'bg-[#ffb7c5] font-semibold text-slate-900'
                      : isToday
                      ? 'border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                      : 'text-slate-700 hover:bg-slate-100'
                  )}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Footer Actions */}
          <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
            <button
              type="button"
              onClick={handleToday}
              className="text-[11px] font-medium text-rose-600 hover:text-rose-700"
            >
              Today
            </button>
            <span className="text-[10px] text-slate-400">dd/mm/yyyy</span>
            <button
              type="button"
              onClick={handleClear}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-700"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
