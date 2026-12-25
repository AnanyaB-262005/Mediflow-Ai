import React from 'react';
import { getStatusBadgeStyle } from '../../utils/clinicHelpers';

export default function StatusBadge({ status, label, showDot = true, className = '' }) {
  const style = getStatusBadgeStyle(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${style.bg} ${style.text} ${className}`}
    >
      {showDot && <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />}
      {label || status}
    </span>
  );
}
