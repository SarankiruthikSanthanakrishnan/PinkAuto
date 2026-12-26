import { forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../lib/utils.js';
import { sanitizeNumericText } from '../lib/parsers.js';

/**
 * PinkPath standard input field (Zoho / Freshworks clean rounded-sm style).
 * Numeric fields always render as type="text" with proper inputMode and sanitization.
 */
export const PinkInput = forwardRef(function PinkInput(
  {
    label,
    hint,
    error,
    type = 'text',
    numericMode,
    prefix,
    suffix,
    icon: Icon,
    mono = false,
    size = 'md',
    required = false,
    className = '',
    wrapperClassName = '',
    value,
    onChange,
    ...rest
  },
  ref
) {
  const [showPassword, setShowPassword] = useState(false);

  const isPassword = type === 'password';
  const isNumeric = Boolean(numericMode);
  const resolvedType = isPassword ? (showPassword ? 'text' : 'password') : isNumeric ? 'text' : type;
  const resolvedInputMode = isNumeric
    ? numericMode === 'integer'
      ? 'numeric'
      : 'decimal'
    : rest.inputMode;

  const handleChange = (e) => {
    if (!onChange) return;
    if (isNumeric) {
      const cleaned = sanitizeNumericText(e.target.value, numericMode);
      onChange({
        ...e,
        target: { ...e.target, value: cleaned, name: e.target.name },
      });
      return;
    }
    onChange(e);
  };

  const sizeClass =
    size === 'sm' ? 'py-1.5 text-xs' : 'py-2 text-sm';

  return (
    <div className={cn('w-full', wrapperClassName)}>
      {label && (
        <label className="mb-1 block text-xs font-medium text-slate-700">
          {label}
          {required && <span className="ml-0.5 text-rose-600">*</span>}
        </label>
      )}

      <div className="relative flex items-center">
        {Icon && (
          <Icon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
        )}

        {prefix && (
          <span className="pointer-events-none absolute left-2.5 text-xs font-medium text-slate-500">
            {prefix}
          </span>
        )}

        <input
          ref={ref}
          type={resolvedType}
          inputMode={resolvedInputMode}
          required={required}
          value={value}
          onChange={handleChange}
          autoComplete={isNumeric ? 'off' : rest.autoComplete}
          className={cn(
            'w-full rounded-sm border bg-white text-slate-900 outline-none transition placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
            error
              ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100'
              : 'border-slate-200 focus:border-rose-500 focus:ring-2 focus:ring-rose-100',
            sizeClass,
            Icon ? 'pl-8' : prefix ? 'pl-7' : 'px-3',
            isPassword || suffix ? 'pr-9' : 'pr-3',
            mono && 'font-mono',
            className
          )}
          {...rest}
        />

        {suffix && !isPassword && (
          <span className="pointer-events-none absolute right-2.5 text-xs font-medium text-slate-500">
            {suffix}
          </span>
        )}

        {isPassword && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setShowPassword((s) => !s)}
            className="absolute right-2.5 rounded-sm p-0.5 text-slate-400 hover:text-slate-700"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>

      {error ? (
        <p className="mt-1 text-[11px] font-medium text-rose-600">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-[11px] text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
});
