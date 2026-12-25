import React from 'react';

export default function EmptyState({
  title = 'No records found',
  description = 'Try adjusting your search or filter criteria.',
  action,
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      {/* Friendly Medical Flat-Style SVG Illustration */}
      <svg
        width="120"
        height="96"
        viewBox="0 0 120 96"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="mb-4"
        aria-hidden="true"
      >
        <circle cx="60" cy="48" r="40" fill="#F0FDFA" />
        <rect
          x="32"
          y="20"
          width="56"
          height="62"
          rx="8"
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="2"
        />
        <rect x="46" y="14" width="28" height="10" rx="4" fill="#0D9488" />
        <path
          d="M54 44H66M60 38V50"
          stroke="#0D9488"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <rect x="42" y="58" width="36" height="4" rx="2" fill="#E2E8F0" />
        <rect x="48" y="67" width="24" height="4" rx="2" fill="#E2E8F0" />
        <circle cx="90" cy="24" r="8" fill="#EEF2FF" stroke="#6366F1" strokeWidth="1.5" />
        <path
          d="M87 24L89.5 26.5L93.5 22"
          stroke="#6366F1"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
      <p className="text-xs text-slate-500 max-w-sm mt-1">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
