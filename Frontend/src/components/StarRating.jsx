import { useState } from 'react';
import { Star } from 'lucide-react';
import { cn } from '../lib/utils.js';

const RATING_LABELS = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

export function StarRating({
  value = 0,
  onChange,
  readOnly = false,
  size = 'md',
  showLabel = false,
  className = '',
}) {
  const [hovered, setHovered] = useState(0);
  const activeValue = !readOnly && hovered > 0 ? hovered : Number(value || 0);
  const sizeClass = size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';

  return (
    <div className={cn('inline-flex items-center gap-1', className)}>
      <div
        className="inline-flex items-center gap-0.5"
        onMouseLeave={() => {
          if (!readOnly) setHovered(0);
        }}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= activeValue;
          if (readOnly) {
            return (
              <Star
                key={star}
                className={cn(
                  sizeClass,
                  filled ? 'fill-amber-400 text-amber-400' : 'fill-slate-100 text-slate-300'
                )}
              />
            );
          }
          return (
            <button
              key={star}
              type="button"
              onMouseEnter={() => setHovered(star)}
              onClick={() => onChange?.(star)}
              aria-label={`Rate ${star} out of 5 stars`}
              className="rounded-sm p-0.5 transition hover:scale-110 focus:outline-none focus:ring-1 focus:ring-[#ffb7c5]"
            >
              <Star
                className={cn(
                  sizeClass,
                  'transition-colors',
                  filled ? 'fill-amber-400 text-amber-400' : 'fill-slate-100 text-slate-300'
                )}
              />
            </button>
          );
        })}
      </div>

      {showLabel && activeValue > 0 && (
        <span className="ml-1 text-xs font-medium text-slate-600">
          {RATING_LABELS[Math.round(activeValue)] || `${activeValue}/5`}
        </span>
      )}
    </div>
  );
}
