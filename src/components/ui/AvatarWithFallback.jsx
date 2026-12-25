import React, { useState } from 'react';
import { getInitials } from '../../utils/clinicHelpers';

export default function AvatarWithFallback({
  src,
  name,
  size = 'md',
  className = '',
  tone = 'teal',
}) {
  const [imgError, setImgError] = useState(false);

  const sizeMap = {
    xs: 'w-7 h-7 text-[11px]',
    sm: 'w-9 h-9 text-xs',
    md: 'w-11 h-11 text-sm',
    lg: 'w-14 h-14 text-base',
    xl: 'w-16 h-16 text-lg',
  };

  const toneMap = {
    teal: 'bg-teal-50 text-teal-700 border-teal-200',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    slate: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  const sizeCls = sizeMap[size] || sizeMap.md;
  const toneCls = toneMap[tone] || toneMap.teal;

  if (!src || imgError) {
    return (
      <div
        className={`${sizeCls} ${toneCls} rounded-full border flex items-center justify-center font-semibold shrink-0 select-none ${className}`}
        title={name}
      >
        {getInitials(name)}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      onError={() => setImgError(true)}
      className={`${sizeCls} rounded-full object-cover border border-slate-200 shrink-0 bg-slate-100 ${className}`}
    />
  );
}
