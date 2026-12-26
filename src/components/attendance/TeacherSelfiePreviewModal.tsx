import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Download,
  ImageOff,
  LogIn,
  LogOut,
  MapPin,
  ShieldCheck,
  X,
  AlertTriangle,
  Pencil,
  Trash2
} from 'lucide-react';
import { TeacherAttendanceRecord } from '../../types';

export interface SelfiePreviewTarget {
  record: TeacherAttendanceRecord;
  roleLabel?: string;
  categoryLabel?: string;
  initialMode?: 'checkin' | 'checkout';
}

interface TeacherSelfiePreviewModalProps {
  target: SelfiePreviewTarget | null;
  onClose: () => void;
  onEdit?: (target: SelfiePreviewTarget, mode: 'checkin' | 'checkout') => void;
  onDelete?: (target: SelfiePreviewTarget, mode: 'checkin' | 'checkout') => void;
}

export const TeacherSelfiePreviewModal: React.FC<TeacherSelfiePreviewModalProps> = ({
  target,
  onClose,
  onEdit,
  onDelete
}) => {
  const [activeMode, setActiveMode] = useState<'checkin' | 'checkout'>('checkin');
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    if (!target) return;
    const hasCheckin = Boolean(target.record.selfieUrl);
    const hasCheckout = Boolean(target.record.checkOutSelfieUrl);
    if (target.initialMode === 'checkout' && hasCheckout) {
      setActiveMode('checkout');
    } else if (hasCheckin) {
      setActiveMode('checkin');
    } else if (hasCheckout) {
      setActiveMode('checkout');
    } else {
      setActiveMode('checkin');
    }
    setImgError(false);
  }, [target]);

  useEffect(() => {
    setImgError(false);
  }, [activeMode]);

  useEffect(() => {
    if (!target) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const { record, roleLabel, categoryLabel } = target;
  const hasCheckinPhoto = Boolean(record.selfieUrl?.trim());
  const hasCheckoutPhoto = Boolean(record.checkOutSelfieUrl?.trim());

  const currentPhotoUrl =
    activeMode === 'checkout'
      ? record.checkOutSelfieUrl || ''
      : record.selfieUrl || '';

  const activeTime =
    activeMode === 'checkout'
      ? record.checkOutTime || '-'
      : record.time || '-';

  const activeLocation =
    activeMode === 'checkout'
      ? record.checkOutLocation || record.location
      : record.location;

  const activeNotes =
    activeMode === 'checkout'
      ? record.checkOutNotes || record.notes
      : record.notes;

  const isLeaveStatus =
    record.status === 'Izin' || record.status === 'Sakit' || record.status === 'Cuti';

  const handleDownloadPhoto = async () => {
    if (!currentPhotoUrl) return;
    const safeName = record.teacherName
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '');
    const modeLabel = activeMode === 'checkout' ? 'keluar' : 'masuk';
    const fileName = `selfie-${modeLabel}-${safeName || 'guru'}-${record.date}.jpg`;

    try {
      if (currentPhotoUrl.startsWith('data:')) {
        const link = document.createElement('a');
        link.href = currentPhotoUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return;
      }

      const response = await fetch(currentPhotoUrl);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      const link = document.createElement('a');
      link.href = currentPhotoUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Foto Selfie Absensi ${record.teacherName}`}
    >
      <div
        className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-emerald-100 font-medium">
              <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                <Camera className="w-3.5 h-3.5" />
                Bukti Foto Selfie Presensi
              </span>
              {categoryLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{categoryLabel}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{record.date}</span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-white truncate mt-0.5">
              {record.teacherName}
            </h3>
            {roleLabel && (
              <p className="text-xs text-emerald-100/90 truncate">{roleLabel}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-emerald-100 hover:text-white hover:bg-white/10 rounded-xl transition-colors shrink-0 cursor-pointer"
            aria-label="Tutup pratinjau foto"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Switcher if both check-in and check-out selfies exist */}
        {(hasCheckinPhoto || hasCheckoutPhoto) && (
          <div className="px-5 pt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveMode('checkin')}
                disabled={!hasCheckinPhoto}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  activeMode === 'checkin'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LogIn className="w-3.5 h-3.5 text-emerald-600" />
                <span>Selfie Masuk</span>
                {record.time && (
                  <span className="font-mono tabular-nums text-[11px] text-slate-500">
                    ({record.time.slice(0, 5)})
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveMode('checkout')}
                disabled={!hasCheckoutPhoto}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  activeMode === 'checkout'
                    ? 'bg-white text-sky-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LogOut className="w-3.5 h-3.5 text-sky-600" />
                <span>Selfie Keluar</span>
                {record.checkOutTime && (
                  <span className="font-mono tabular-nums text-[11px] text-slate-500">
                    ({record.checkOutTime.slice(0, 5)})
                  </span>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {currentPhotoUrl && !imgError && (
                <button
                  type="button"
                  onClick={handleDownloadPhoto}
                  className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Foto</span>
                </button>
              )}
              {onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(target, activeMode)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(target, activeMode)}
                  className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Photo Canvas */}
        <div className="p-5 space-y-4">
          <div className="relative bg-slate-950 rounded-2xl overflow-hidden border border-slate-200 flex items-center justify-center min-h-[260px] max-h-[58vh]">
            {currentPhotoUrl && !imgError ? (
              <>
                <img
                  src={currentPhotoUrl}
                  alt={`Foto selfie ${activeMode === 'checkout' ? 'keluar' : 'masuk'} ${record.teacherName}`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full max-h-[56vh] object-contain"
                />
                <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-4 py-3 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold flex items-center gap-1.5">
                    {activeMode === 'checkout' ? (
                      <LogOut className="w-4 h-4 text-sky-300" />
                    ) : (
                      <LogIn className="w-4 h-4 text-emerald-300" />
                    )}
                    {activeMode === 'checkout' ? 'Presensi Keluar' : 'Presensi Masuk'}
                  </span>
                  <span className="font-mono tabular-nums font-bold">
                    {record.date} · {activeTime} WIB
                  </span>
                </div>
              </>
            ) : (
              <div className="py-12 px-6 text-center text-slate-300 space-y-2">
                <ImageOff className="w-10 h-10 mx-auto text-slate-500" />
                <p className="text-sm font-semibold text-white">
                  Foto selfie {activeMode === 'checkout' ? 'keluar' : 'masuk'} belum tersedia
                </p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Catatan presensi ini direkam tanpa lampiran foto kamera atau foto lama telah diringkas.
                </p>
              </div>
            )}
          </div>

          {/* Attendance & GPS Verification Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                <span>Waktu &amp; Status Presensi</span>
              </div>
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                {record.status === 'Hadir Tepat Waktu' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : record.status === 'Terlambat' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                )}
                <span>{record.status}</span>
              </div>
              <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                Masuk: {record.time || '-'} WIB
                {record.checkOutTime ? ` · Keluar: ${record.checkOutTime} WIB` : ''}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                <span>Validasi Lokasi GPS</span>
              </div>
              {isLeaveStatus ? (
                <div className="font-bold text-emerald-800">
                  ACC Resmi Kepala Sekolah / Pemilik Akun
                </div>
              ) : activeLocation ? (
                <>
                  <div
                    className={`font-bold ${
                      activeLocation.inRadius ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {activeLocation.inRadius
                      ? `Dalam Radius Sekolah (${activeLocation.distanceMeters}m)`
                      : `Di Luar Radius Sekolah (${activeLocation.distanceMeters}m)`}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {activeLocation.addressDescription ||
                      `${activeLocation.lat.toFixed(5)}, ${activeLocation.lng.toFixed(5)}`}
                  </div>
                </>
              ) : (
                <div className="text-slate-500">Data lokasi tidak tersedia</div>
              )}
            </div>
          </div>

          {activeNotes && (
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
              <span className="font-bold text-slate-900">Catatan Tugas: </span>
              <span>{activeNotes}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
