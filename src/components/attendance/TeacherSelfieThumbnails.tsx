import React, { useState } from 'react';
import { Camera, ImageOff, Maximize2 } from 'lucide-react';
import { TeacherAttendanceRecord } from '../../types';

interface SelfieThumbItemProps {
  src: string;
  label: string;
  timeText?: string;
  alt: string;
  tone: 'checkin' | 'checkout';
  size?: 'sm' | 'md';
  onClick: () => void;
}

const SelfieThumbItem: React.FC<SelfieThumbItemProps> = ({
  src,
  label,
  timeText,
  alt,
  tone,
  size = 'sm',
  onClick
}) => {
  const [hasError, setHasError] = useState(false);
  const dimClass = size === 'md' ? 'w-12 h-12' : 'w-10 h-10';

  if (hasError) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={`Lihat detail ${label}`}
        className={`${dimClass} rounded-xl border border-slate-200 bg-slate-100 text-slate-400 flex flex-col items-center justify-center hover:bg-slate-200 transition-colors shrink-0 cursor-pointer`}
      >
        <ImageOff className="w-3.5 h-3.5" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={`Klik untuk perbesar ${label}${timeText ? ` (${timeText} WIB)` : ''}`}
      className={`group relative ${dimClass} rounded-xl overflow-hidden border ${
        tone === 'checkout' ? 'border-sky-300' : 'border-emerald-300'
      } bg-slate-900 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-600`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className="w-full h-full object-cover transition-transform duration-150 group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
        <Maximize2 className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
      <span
        className={`absolute bottom-0 inset-x-0 text-[8px] font-bold text-white text-center leading-tight py-0.5 ${
          tone === 'checkout' ? 'bg-sky-900/80' : 'bg-emerald-900/80'
        }`}
      >
        {label}
      </span>
    </button>
  );
};

interface TeacherSelfieThumbnailsProps {
  record?: TeacherAttendanceRecord | null;
  personName: string;
  size?: 'sm' | 'md';
  onPreview: (mode: 'checkin' | 'checkout') => void;
}

export const TeacherSelfieThumbnails: React.FC<TeacherSelfieThumbnailsProps> = ({
  record,
  personName,
  size = 'sm',
  onPreview
}) => {
  const hasCheckin = Boolean(record?.selfieUrl?.trim());
  const hasCheckout = Boolean(record?.checkOutSelfieUrl?.trim());

  if (!record || (!hasCheckin && !hasCheckout)) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 whitespace-nowrap">
        <Camera className="w-3.5 h-3.5 text-slate-300" />
        <span>Belum ada</span>
      </span>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5">
      {hasCheckin && (
        <SelfieThumbItem
          src={record.selfieUrl}
          label="Masuk"
          timeText={record.time?.slice(0, 5)}
          alt={`Selfie masuk ${personName}`}
          tone="checkin"
          size={size}
          onClick={() => onPreview('checkin')}
        />
      )}
      {hasCheckout && record.checkOutSelfieUrl && (
        <SelfieThumbItem
          src={record.checkOutSelfieUrl}
          label="Keluar"
          timeText={record.checkOutTime?.slice(0, 5)}
          alt={`Selfie keluar ${personName}`}
          tone="checkout"
          size={size}
          onClick={() => onPreview('checkout')}
        />
      )}
    </div>
  );
};
