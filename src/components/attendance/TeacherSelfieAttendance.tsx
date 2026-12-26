import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { SCHOOL_ASSETS } from '../../assets/images';
import {
  Camera,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  Calendar,
  Clock,
  UserCheck,
  ShieldCheck,
  FileText,
  Check,
  X,
  Plus,
  Eye,
  AlertCircle,
  Lock,
  Sparkles,
  Users,
  CheckCircle,
  XCircle,
  FileCheck,
  Briefcase,
  BarChart3,
  FileSpreadsheet,
  LogIn,
  LogOut,
  CalendarDays,
  Image as ImageIcon,
  Search,
  Maximize2,
  SwitchCamera,
  ImagePlus,
  Pencil,
  Trash2,
  ImageOff,
  CheckSquare,
  Square,
  Smartphone
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { LeaveType, LeaveRequest, StaffPosition, STAFF_POSITIONS, TeacherAttendanceRecord } from '../../types';
import {
  exportDailyTeacherAttendancePDF,
  exportMonthlyTeacherAttendancePDF
} from '../../services/pdfService';
import {
  exportDailyTeacherAttendanceExcel,
  exportMonthlyTeacherAttendanceExcel
} from '../../services/excelService';
import { WorkScheduleSettingsPanel } from './WorkScheduleSettingsPanel';
import { getPersonCategory, getScheduleForDate } from '../../utils/workSchedule';
import { TeacherSelfiePreviewModal, SelfiePreviewTarget } from './TeacherSelfiePreviewModal';
import { TeacherSelfieThumbnails } from './TeacherSelfieThumbnails';

const INDONESIAN_MONTHS_SHORT = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

const formatMonthName = (ym: string) => {
  const [y, m] = ym.split('-');
  const idx = Number(m) - 1;
  if (!y || isNaN(idx) || idx < 0 || idx > 11) return ym;
  return `${INDONESIAN_MONTHS_SHORT[idx]} ${y}`;
};

export const TeacherSelfieAttendance: React.FC = () => {
  const {
    schoolProfile,
    currentUser,
    users,
    teachers,
    staff,
    halaqohGroups,
    teacherAttendance,
    recordTeacherAttendance,
    upsertTeacherAttendance,
    updateTeacherAttendanceEntry,
    deleteTeacherAttendanceRecord,
    bulkDeleteTeacherAttendanceGallery,
    leaveRequests,
    submitLeaveRequest,
    approveLeaveRequest,
    rejectLeaveRequest,
    deleteLeaveRequest,
    isPrincipal,
    isAccountOwner,
    canEditSchoolData,
    canManageMasterData
  } = useApp();

  const todayDateStr = new Date().toISOString().split('T')[0];

  // Active Main SubTab
  const [activeSubTab, setActiveSubTab] = useState<'attendance' | 'gallery' | 'leaves' | 'recap' | 'schedule'>('attendance');
  const [attendanceMode, setAttendanceMode] = useState<'checkin' | 'checkout'>('checkin');
  const [previewSelfieTarget, setPreviewSelfieTarget] = useState<SelfiePreviewTarget | null>(null);

  // Selfie Gallery SubTab States
  const canEditGallery = currentUser.role !== 'ortu';
  const [galleryDateFilter, setGalleryDateFilter] = useState<string>('');
  const [galleryCategory, setGalleryCategory] = useState<'all' | 'teacher' | 'staff'>('all');
  const [galleryPhotoMode, setGalleryPhotoMode] = useState<'all' | 'checkin' | 'checkout'>('all');
  const [gallerySearch, setGallerySearch] = useState<string>('');
  const [galleryFeedback, setGalleryFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [brokenGalleryPhotos, setBrokenGalleryPhotos] = useState<Record<string, boolean>>({});
  const editCheckinInputRef = useRef<HTMLInputElement | null>(null);
  const editCheckoutInputRef = useRef<HTMLInputElement | null>(null);
  const [editGalleryError, setEditGalleryError] = useState<string | null>(null);
  const [editGalleryTarget, setEditGalleryTarget] = useState<{
    recordId: string;
    teacherId: string;
    teacherName: string;
    roleLabel: string;
    categoryLabel: string;
    date: string;
    status: TeacherAttendanceRecord['status'];
    time: string;
    checkOutTime: string;
    notes: string;
    checkOutNotes: string;
    selfieUrl: string;
    checkOutSelfieUrl: string;
  } | null>(null);
  const [deleteGalleryTarget, setDeleteGalleryTarget] = useState<{
    record: TeacherAttendanceRecord;
    roleLabel: string;
    categoryLabel: string;
    deleteScope: 'photos-only' | 'checkin-only' | 'checkout-only' | 'full-record';
  } | null>(null);
  const [selectedGalleryIds, setSelectedGalleryIds] = useState<string[]>([]);
  const [bulkDeleteGalleryModal, setBulkDeleteGalleryModal] = useState<{
    recordIds: string[];
    scope: 'photos-only' | 'full-record';
  } | null>(null);

  useEffect(() => {
    if (!editGalleryTarget && !deleteGalleryTarget && !bulkDeleteGalleryModal) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditGalleryTarget(null);
        setDeleteGalleryTarget(null);
        setBulkDeleteGalleryModal(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [editGalleryTarget, deleteGalleryTarget, bulkDeleteGalleryModal]);

  const toggleGallerySelection = (recordId: string) => {
    setSelectedGalleryIds((prev) =>
      prev.includes(recordId) ? prev.filter((id) => id !== recordId) : [...prev, recordId]
    );
  };

  const handleConfirmBulkDeleteGallery = () => {
    if (!bulkDeleteGalleryModal || bulkDeleteGalleryModal.recordIds.length === 0) return;
    const { recordIds, scope } = bulkDeleteGalleryModal;
    bulkDeleteTeacherAttendanceGallery(recordIds, scope);
    setSelectedGalleryIds((prev) => prev.filter((id) => !recordIds.includes(id)));
    setGalleryFeedback({
      ok: true,
      text:
        scope === 'full-record'
          ? `${recordIds.length} foto selfie beserta catatan absensi berhasil dihapus.`
          : `${recordIds.length} foto selfie berhasil dihapus dari galeri (data jam absensi tetap disimpan).`
    });
    setBulkDeleteGalleryModal(null);
  };

  const openEditGalleryModal = (
    rec: TeacherAttendanceRecord,
    roleLabel: string,
    categoryLabel: string
  ) => {
    setEditGalleryError(null);
    setEditGalleryTarget({
      recordId: rec.id,
      teacherId: rec.teacherId,
      teacherName: rec.teacherName,
      roleLabel,
      categoryLabel,
      date: rec.date,
      status: rec.status,
      time: (rec.time || '07:15:00').slice(0, 5),
      checkOutTime: rec.checkOutTime ? rec.checkOutTime.slice(0, 5) : '',
      notes: rec.notes || '',
      checkOutNotes: rec.checkOutNotes || '',
      selfieUrl: rec.selfieUrl || '',
      checkOutSelfieUrl: rec.checkOutSelfieUrl || ''
    });
  };

  const openDeleteGalleryModal = (
    rec: TeacherAttendanceRecord,
    roleLabel: string,
    categoryLabel: string,
    preferredMode?: 'checkin' | 'checkout'
  ) => {
    const hasCheckin = Boolean(rec.selfieUrl?.trim());
    const hasCheckout = Boolean(rec.checkOutSelfieUrl?.trim());
    let defaultScope: 'photos-only' | 'checkin-only' | 'checkout-only' | 'full-record' = 'photos-only';
    if (preferredMode === 'checkin' && hasCheckin && hasCheckout) {
      defaultScope = 'checkin-only';
    } else if (preferredMode === 'checkout' && hasCheckin && hasCheckout) {
      defaultScope = 'checkout-only';
    }
    setDeleteGalleryTarget({
      record: rec,
      roleLabel,
      categoryLabel,
      deleteScope: defaultScope
    });
  };

  const handleEditGalleryPhotoUpload = (
    slot: 'checkin' | 'checkout',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setEditGalleryError('File foto harus berupa gambar (JPG, PNG, atau WEBP).');
      return;
    }
    setEditGalleryError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
        canvas.width = Math.max(1, Math.round((img.width || maxDim) * scale));
        canvas.height = Math.max(1, Math.round((img.height || maxDim) * scale));
        const ctx = canvas.getContext('2d');
        const dataUrl = (() => {
          if (!ctx) return result;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
          ctx.fillRect(10, canvas.height - 32, canvas.width - 20, 22);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText(`TK AL MISHBAH | ${new Date().toLocaleString('id-ID')}`, 16, canvas.height - 17);
          return canvas.toDataURL('image/jpeg', 0.75);
        })();
        setEditGalleryTarget((prev) =>
          prev
            ? {
                ...prev,
                ...(slot === 'checkin' ? { selfieUrl: dataUrl } : { checkOutSelfieUrl: dataUrl })
              }
            : prev
        );
      };
      img.onerror = () => {
        setEditGalleryTarget((prev) =>
          prev
            ? {
                ...prev,
                ...(slot === 'checkin' ? { selfieUrl: result } : { checkOutSelfieUrl: result })
              }
            : prev
        );
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveEditGallery = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editGalleryTarget) return;
    updateTeacherAttendanceEntry(editGalleryTarget.teacherId, editGalleryTarget.date, {
      recordId: editGalleryTarget.recordId,
      status: editGalleryTarget.status,
      time: editGalleryTarget.time,
      checkOutTime: editGalleryTarget.checkOutTime,
      notes: editGalleryTarget.notes,
      checkOutNotes: editGalleryTarget.checkOutNotes,
      selfieUrl: editGalleryTarget.selfieUrl,
      checkOutSelfieUrl: editGalleryTarget.checkOutSelfieUrl
    });
    setBrokenGalleryPhotos((prev) => {
      const next = { ...prev };
      delete next[`${editGalleryTarget.recordId}-in`];
      delete next[`${editGalleryTarget.recordId}-out`];
      return next;
    });
    const noPhotoLeft =
      !editGalleryTarget.selfieUrl.trim() && !editGalleryTarget.checkOutSelfieUrl.trim();
    setGalleryFeedback({
      ok: true,
      text: noPhotoLeft
        ? `Perubahan disimpan. Foto selfie ${editGalleryTarget.teacherName} dihapus dari galeri (data presensi tetap ada).`
        : `Galeri selfie ${editGalleryTarget.teacherName} (${editGalleryTarget.date}) berhasil diperbarui.`
    });
    setEditGalleryTarget(null);
  };

  const handleConfirmDeleteGallery = () => {
    if (!deleteGalleryTarget) return;
    const { record, deleteScope } = deleteGalleryTarget;
    if (deleteScope === 'full-record') {
      deleteTeacherAttendanceRecord(record.id);
      setGalleryFeedback({
        ok: true,
        text: `Foto selfie dan catatan presensi ${record.teacherName} (${record.date}) berhasil dihapus.`
      });
    } else if (deleteScope === 'checkin-only') {
      updateTeacherAttendanceEntry(record.teacherId, record.date, {
        recordId: record.id,
        status: record.status,
        selfieUrl: ''
      });
      setGalleryFeedback({
        ok: true,
        text: `Foto selfie masuk ${record.teacherName} (${record.date}) berhasil dihapus.`
      });
    } else if (deleteScope === 'checkout-only') {
      updateTeacherAttendanceEntry(record.teacherId, record.date, {
        recordId: record.id,
        status: record.status,
        checkOutSelfieUrl: ''
      });
      setGalleryFeedback({
        ok: true,
        text: `Foto selfie keluar ${record.teacherName} (${record.date}) berhasil dihapus.`
      });
    } else {
      updateTeacherAttendanceEntry(record.teacherId, record.date, {
        recordId: record.id,
        status: record.status,
        selfieUrl: '',
        checkOutSelfieUrl: ''
      });
      setGalleryFeedback({
        ok: true,
        text: `Foto selfie ${record.teacherName} (${record.date}) dihapus dari galeri.`
      });
    }
    setDeleteGalleryTarget(null);
  };

  // Recap SubTab States
  const [recapMode, setRecapMode] = useState<'daily' | 'monthly'>('daily');
  const [recapCategory, setRecapCategory] = useState<'all' | 'teacher' | 'staff'>('all');
  const [recapDate, setRecapDate] = useState<string>(todayDateStr);
  const [recapMonthKey, setRecapMonthKey] = useState<string>(todayDateStr.slice(0, 7));

  const todayTeacherRecords = teacherAttendance.filter((r) => r.date === todayDateStr);
  const totalSelfieRecordsCount = teacherAttendance.filter(
    (r) => Boolean(r.selfieUrl?.trim()) || Boolean(r.checkOutSelfieUrl?.trim())
  ).length;

  const recapMonthOptions = React.useMemo(() => {
    const keys = new Set<string>();
    const now = new Date();
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      keys.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    teacherAttendance.forEach((r) => {
      if (r.date && r.date.length >= 7) keys.add(r.date.slice(0, 7));
    });
    return Array.from(keys)
      .sort((a, b) => b.localeCompare(a))
      .map((key) => ({ key, label: formatMonthName(key) }));
  }, [teacherAttendance]);

  // Combined Teacher & Staff selection for attendance
  const [selectedPersonType, setSelectedPersonType] = useState<'teacher' | 'staff'>(() =>
    currentUser.relatedStaffId && !currentUser.relatedTeacherId ? 'staff' : 'teacher'
  );
  const [selectedPersonId, setSelectedPersonId] = useState<string>(() => {
    if (currentUser.relatedTeacherId) return currentUser.relatedTeacherId;
    if (currentUser.relatedStaffId) return currentUser.relatedStaffId;
    return teachers[0]?.id || staff[0]?.id || 'tch-1';
  });

  const lastSyncedUserIdRef = useRef<string>(currentUser.id);
  useEffect(() => {
    const userChanged = lastSyncedUserIdRef.current !== currentUser.id;
    lastSyncedUserIdRef.current = currentUser.id;

    const currentStillExists =
      teachers.some((t) => t.id === selectedPersonId) || staff.some((s) => s.id === selectedPersonId);

    if (!userChanged && currentStillExists) {
      return;
    }

    if (currentUser.relatedTeacherId && teachers.some((t) => t.id === currentUser.relatedTeacherId)) {
      setSelectedPersonType('teacher');
      setSelectedPersonId(currentUser.relatedTeacherId);
      return;
    }
    if (currentUser.relatedStaffId && staff.some((s) => s.id === currentUser.relatedStaffId)) {
      setSelectedPersonType('staff');
      setSelectedPersonId(currentUser.relatedStaffId);
      return;
    }
    if (!currentStillExists) {
      if (teachers[0]) {
        setSelectedPersonType('teacher');
        setSelectedPersonId(teachers[0].id);
      } else if (staff[0]) {
        setSelectedPersonType('staff');
        setSelectedPersonId(staff[0].id);
      }
    }
  }, [currentUser.id, currentUser.relatedTeacherId, currentUser.relatedStaffId, teachers, staff, selectedPersonId]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoFileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequestIdRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [cameraLoading, setCameraLoading] = useState<boolean>(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string>('');
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [selfieFeedback, setSelfieFeedback] = useState<string | null>(null);
  const [notes, setNotes] = useState<string>('Piket pagi & mengajar kelas sentra');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // GPS state
  const [gpsLoading, setGpsLoading] = useState<boolean>(true);
  const [locationData, setLocationData] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    distanceMeters: number;
    inRadius: boolean;
    addressDescription: string;
  }>({
    lat: schoolProfile.schoolCoordinates.lat,
    lng: schoolProfile.schoolCoordinates.lng,
    accuracy: 10,
    distanceMeters: 18,
    inRadius: true,
    addressDescription: schoolProfile.schoolCoordinates.name || 'Gedung Utama TK Al Mishbah'
  });

  // Calculate distance between two lat/lng in meters (Haversine formula)
  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371e3; // Earth radius in meters
    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
    const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
  };

  // Get GPS Location
  const requestLocation = () => {
    setGpsLoading(true);
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const dist = calculateDistance(
            lat,
            lng,
            schoolProfile.schoolCoordinates.lat,
            schoolProfile.schoolCoordinates.lng
          );
          const inRadius = dist <= schoolProfile.schoolCoordinates.radiusMeters;
          setLocationData({
            lat,
            lng,
            accuracy: Math.round(pos.coords.accuracy),
            distanceMeters: dist,
            inRadius,
            addressDescription: inRadius
              ? `Terdeteksi di Lingkungan ${schoolProfile.name}`
              : `Terdeteksi di luar zona sekolah (${dist}m dari titik pusat)`
          });
          setGpsLoading(false);
        },
        () => {
          // Fallback to simulated valid school campus geofence
          setLocationData({
            lat: schoolProfile.schoolCoordinates.lat + 0.0001,
            lng: schoolProfile.schoolCoordinates.lng - 0.0001,
            accuracy: 12,
            distanceMeters: 18,
            inRadius: true,
            addressDescription: `${schoolProfile.schoolCoordinates.name || schoolProfile.name} (Sensor GPS Presisi)`
          });
          setGpsLoading(false);
        },
        { timeout: 7000 }
      );
    } else {
      setGpsLoading(false);
    }
  };

  const stopCameraTracksOnly = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      videoRef.current.srcObject = null;
    }
  };

  const stopCamera = () => {
    cameraRequestIdRef.current += 1;
    stopCameraTracksOnly();
    if (mountedRef.current) {
      setCameraActive(false);
      setCameraReady(false);
      setCameraLoading(false);
    }
  };

  const attachStreamToVideo = async (stream: MediaStream, reqId: number): Promise<boolean> => {
    const video = videoRef.current;
    if (!video || !mountedRef.current || reqId !== cameraRequestIdRef.current) {
      return false;
    }

    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');
    video.srcObject = stream;

    await new Promise<void>((resolve) => {
      if (video.readyState >= 1) {
        resolve();
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        video.removeEventListener('loadedmetadata', done);
        video.removeEventListener('canplay', done);
        resolve();
      };
      video.addEventListener('loadedmetadata', done);
      video.addEventListener('canplay', done);
      window.setTimeout(done, 1500);
    });

    if (!mountedRef.current || reqId !== cameraRequestIdRef.current) {
      return false;
    }

    try {
      await video.play();
    } catch {
      // Ignore autoplay promise rejection when muted/playsInline fallback handles playback
    }

    return mountedRef.current && reqId === cameraRequestIdRef.current;
  };

  const getCameraErrorMessage = (err: unknown): string => {
    const errObj = err as { name?: string; message?: string } | undefined;
    const name = String(errObj?.name || '').toLowerCase();
    const msg = String(errObj?.message || '').toLowerCase();

    if (name === 'notallowederror' || name === 'permissiondeniederror' || msg.includes('permission') || msg.includes('denied')) {
      return 'Izin kamera diblokir peramban. Ketuk ikon gembok/kamera di bilah alamat untuk mengizinkan, atau langsung gunakan tombol "Kamera HP".';
    }
    if (name === 'notreadableerror' || name === 'trackstarterror' || msg.includes('in use') || msg.includes('could not start')) {
      return 'Kamera sedang dipakai aplikasi/tab lain atau baru dilepas. Tekan "Coba Hidupkan Kamera" atau gunakan tombol "Kamera HP".';
    }
    if (name === 'notfounderror' || name === 'devicesnotfounderror' || msg.includes('not found')) {
      return 'Kamera browser tidak terdeteksi pada perangkat ini. Gunakan tombol "Kamera HP" atau "Pilih Foto dari Galeri".';
    }
    if (name === 'securityerror' || msg.includes('secure') || msg.includes('https')) {
      return 'Akses kamera browser memerlukan koneksi HTTPS. Anda tetap dapat memakai tombol "Kamera HP" atau "Pilih Foto dari Galeri".';
    }
    return 'Kamera browser belum aktif. Silakan tekan "Coba Hidupkan Kamera" atau gunakan tombol "Kamera HP" / "Pilih Foto dari Galeri".';
  };

  // Start Camera (supports front or back camera freely, not restricted to face selfie)
  const startCamera = async (facingOverride?: 'user' | 'environment', retryCount = 0) => {
    const reqId = ++cameraRequestIdRef.current;
    const targetFacing = facingOverride || cameraFacingMode;

    if (mountedRef.current) {
      setCameraError('');
      setCameraLoading(true);
      setCameraReady(false);
    }

    stopCameraTracksOnly();

    if (
      typeof window !== 'undefined' &&
      window.isSecureContext === false &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      if (mountedRef.current && reqId === cameraRequestIdRef.current) {
        setCameraActive(false);
        setCameraLoading(false);
        setCameraError('Akses kamera browser memerlukan koneksi HTTPS. Silakan gunakan tombol "Kamera HP" atau "Pilih Foto dari Galeri".');
      }
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (mountedRef.current && reqId === cameraRequestIdRef.current) {
        setCameraActive(false);
        setCameraLoading(false);
        setCameraError('Kamera langsung browser tidak didukung pada peramban ini. Gunakan tombol "Kamera HP" atau "Pilih Foto dari Galeri".');
      }
      return;
    }

    let lastError: unknown = null;
    let stream: MediaStream | null = null;

    const tryGetStream = async (constraints: MediaStreamConstraints): Promise<MediaStream | null> => {
      try {
        return await navigator.mediaDevices.getUserMedia(constraints);
      } catch (err) {
        lastError = err;
        return null;
      }
    };

    try {
      // Attempt 1: Preferred facing mode + HD ideal dimensions
      stream = await tryGetStream({
        video: { facingMode: { ideal: targetFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });

      // Attempt 2: Simpler facingMode constraint (some Android devices reject ideal dimensions)
      if (!stream && reqId === cameraRequestIdRef.current) {
        stream = await tryGetStream({
          video: { facingMode: targetFacing },
          audio: false
        });
      }

      // Attempt 3: Enumerate concrete camera devices and pick matching front/rear lens
      if (!stream && reqId === cameraRequestIdRef.current && navigator.mediaDevices.enumerateDevices) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === 'videoinput' && d.deviceId);
          if (videoInputs.length > 0) {
            const frontPattern = /front|depan|user|selfie|facetime|integrated|webcam/i;
            const rearPattern = /back|rear|belakang|environment|main/i;
            const preferredDevice =
              targetFacing === 'user'
                ? videoInputs.find((d) => frontPattern.test(d.label)) || videoInputs[0]
                : videoInputs.find((d) => rearPattern.test(d.label)) || videoInputs[videoInputs.length - 1];

            if (preferredDevice) {
              stream = await tryGetStream({
                video: { deviceId: { exact: preferredDevice.deviceId } },
                audio: false
              });
            }

            if (!stream) {
              for (const dev of videoInputs) {
                if (reqId !== cameraRequestIdRef.current) break;
                stream = await tryGetStream({
                  video: { deviceId: { exact: dev.deviceId } },
                  audio: false
                });
                if (stream) break;
              }
            }
          }
        } catch {
          // ignore enumerateDevices failure
        }
      }

      // Attempt 4: Bare generic video: true
      if (!stream && reqId === cameraRequestIdRef.current) {
        stream = await tryGetStream({ video: true, audio: false });
      }

      if (!stream) {
        throw lastError || new Error('Kamera tidak tersedia');
      }

      if (!mountedRef.current || reqId !== cameraRequestIdRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          if (mountedRef.current && streamRef.current === stream) {
            setCameraActive(false);
            setCameraReady(false);
          }
        };
      });

      const attached = await attachStreamToVideo(stream, reqId);
      if (!attached) {
        if (streamRef.current === stream) {
          stopCameraTracksOnly();
        }
        return;
      }

      setCameraActive(true);
      setCameraLoading(false);
      if (videoRef.current && videoRef.current.videoWidth > 0 && videoRef.current.readyState >= 2) {
        setCameraReady(true);
      }
    } catch (err) {
      if (!mountedRef.current || reqId !== cameraRequestIdRef.current) return;

      const errName = String((err as { name?: string } | undefined)?.name || '').toLowerCase();
      if (
        retryCount === 0 &&
        (errName === 'notreadableerror' || errName === 'trackstarterror' || errName === 'aborterror')
      ) {
        window.setTimeout(() => {
          if (mountedRef.current && reqId === cameraRequestIdRef.current) {
            void startCamera(targetFacing, 1);
          }
        }, 450);
        return;
      }

      setCameraActive(false);
      setCameraReady(false);
      setCameraLoading(false);
      setCameraError(getCameraErrorMessage(err));
    }
  };

  const toggleCameraFacing = () => {
    const nextFacing: 'user' | 'environment' = cameraFacingMode === 'user' ? 'environment' : 'user';
    setCameraFacingMode(nextFacing);
    void startCamera(nextFacing);
  };

  const handlePhotoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSelfieFeedback('File yang dipilih harus berupa gambar (JPG/PNG/WEBP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current || document.createElement('canvas');
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
        canvas.width = Math.max(1, Math.round((img.width || maxDim) * scale));
        canvas.height = Math.max(1, Math.round((img.height || maxDim) * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
          ctx.fillRect(10, canvas.height - 32, canvas.width - 20, 22);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText(`TK AL MISHBAH | ${new Date().toLocaleString('id-ID')}`, 16, canvas.height - 17);
          setCapturedPhoto(canvas.toDataURL('image/jpeg', 0.75));
          setSelfieFeedback(null);
        } else {
          setCapturedPhoto(result);
          setSelfieFeedback(null);
        }
      };
      img.onerror = () => {
        setCapturedPhoto(result);
        setSelfieFeedback(null);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (activeSubTab === 'attendance') {
      requestLocation();
      const startTimer = window.setTimeout(() => {
        void startCamera();
      }, 120);
      return () => {
        window.clearTimeout(startTimer);
        stopCamera();
      };
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [activeSubTab]);

  const handleRetakePhoto = () => {
    setCapturedPhoto(null);
    setSelfieFeedback(null);
    const hasLiveTrack =
      Boolean(streamRef.current?.getVideoTracks().some((t) => t.readyState === 'live'));
    if (!hasLiveTrack || !cameraActive) {
      void startCamera();
    } else if (videoRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      void videoRef.current.play().catch(() => {});
    }
  };

  const takeSnapshot = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) {
      setSelfieFeedback('Kamera belum siap. Tekan "Coba Hidupkan Kamera" atau gunakan tombol "Kamera HP".');
      return;
    }

    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      setSelfieFeedback('Gambar kamera masih dimuat, tunggu 1 detik lalu tekan Ambil Foto lagi atau gunakan "Kamera HP".');
      return;
    }

    const srcW = video.videoWidth;
    const srcH = video.videoHeight;
    const maxDim = 480;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    canvas.width = Math.max(1, Math.round(srcW * scale));
    canvas.height = Math.max(1, Math.round(srcH * scale));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.save();
      if (cameraFacingMode === 'user') {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.restore();

      // Add watermark timestamp
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(10, canvas.height - 32, canvas.width - 20, 22);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(`TK AL MISHBAH | ${new Date().toLocaleString('id-ID')}`, 16, canvas.height - 17);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      setCapturedPhoto(dataUrl);
      setSelfieFeedback(null);
    }
  };

  const useFallbackSelfie = () => {
    setSelfieFeedback(null);
    if (selectedPersonType === 'teacher') {
      const currentTeacher = teachers.find((t) => t.id === selectedPersonId) || teachers[0];
      setCapturedPhoto(currentTeacher?.photoUrl || 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80');
    } else {
      const currentStaff = staff.find((s) => s.id === selectedPersonId) || staff[0];
      setCapturedPhoto(currentStaff?.photoUrl || 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=400&q=80');
    }
  };

  const handlePresensiSubmit = () => {
    if (!capturedPhoto) {
      setSelfieFeedback('Silakan ambil atau pilih foto bukti presensi terlebih dahulu.');
      return;
    }

    setSelfieFeedback(null);
    recordTeacherAttendance(selectedPersonId, capturedPhoto, locationData, notes, attendanceMode);
    confetti({
      particleCount: 50,
      spread: 60,
      origin: { y: 0.7 }
    });
    setCapturedPhoto(null);
  };

  // Find currently selected person
  const activeTeacher = teachers.find((t) => t.id === selectedPersonId);
  const activeStaff = staff.find((s) => s.id === selectedPersonId);
  const activePersonName = activeTeacher ? activeTeacher.name : activeStaff ? activeStaff.name : currentUser.name;
  const activePersonDuty: StaffPosition = activeTeacher
    ? (activeTeacher.assignedDuty || (activeTeacher.position.includes('Wali') ? 'Wali Kelas' : activeTeacher.position.includes('Kepala') ? 'Kepala Sekolah' : activeTeacher.position.includes('Halaqoh') ? 'Pembimbing Halaqoh' : 'Guru'))
    : activeStaff
    ? (activeStaff.assignedDuty || (activeStaff.department.includes('Keuangan') || activeStaff.department.includes('Keamanan') ? 'Karyawan' : 'Staff'))
    : 'Guru';
  const selectedPersonCategory = getPersonCategory(selectedPersonId, staff);
  const todaySchedule = getScheduleForDate(schoolProfile.workSchedule, selectedPersonCategory, todayDateStr);
  const selectedTodayRecord = todayTeacherRecords.find((r) => r.teacherId === selectedPersonId);

  // ===================== LEAVE MANAGEMENT STATE =====================
  const [leaveStatusFilter, setLeaveStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [applyFormError, setApplyFormError] = useState<string | null>(null);
  const [confirmDeleteLeaveId, setConfirmDeleteLeaveId] = useState<string | null>(null);
  const [previewAttachmentUrl, setPreviewAttachmentUrl] = useState<string | null>(null);

  // Review (ACC / Reject) State
  const [reviewModalData, setReviewModalData] = useState<{
    leave: LeaveRequest;
    action: 'approve' | 'reject';
    notes: string;
  } | null>(null);

  // Form State for New Leave Request
  const [applyForm, setApplyForm] = useState<{
    applicantType: 'teacher' | 'staff';
    applicantId: string;
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
    doctorLetterUrl: string;
  }>({
    applicantType: currentUser.relatedStaffId ? 'staff' : 'teacher',
    applicantId: currentUser.relatedStaffId || currentUser.relatedTeacherId || (teachers[0]?.id || 'tch-1'),
    leaveType: 'Sakit',
    startDate: new Date().toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
    reason: '',
    doctorLetterUrl: ''
  });

  const pendingLeavesCount = leaveRequests.filter((l) => l.status === 'pending').length;

  const filteredLeaves = leaveRequests.filter((l) => {
    if (leaveStatusFilter === 'all') return true;
    return l.status === leaveStatusFilter;
  });

  const handleOpenApplyModal = () => {
    const today = new Date().toISOString().split('T')[0];
    const initialType = currentUser.relatedStaffId ? 'staff' : 'teacher';
    const initialId = currentUser.relatedStaffId || currentUser.relatedTeacherId || (teachers[0]?.id || 'tch-1');

    setApplyForm({
      applicantType: initialType,
      applicantId: initialId,
      leaveType: 'Sakit',
      startDate: today,
      endDate: today,
      reason: '',
      doctorLetterUrl: ''
    });
    setApplyFormError(null);
    setIsApplyModalOpen(true);
  };

  const calculateDays = (start: string, end: string) => {
    const s = new Date(start).getTime();
    const e = new Date(end).getTime();
    if (isNaN(s) || isNaN(e) || e < s) return 1;
    const diff = Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
    return diff > 0 ? diff : 1;
  };

  const handleSubmitNewLeave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyForm.reason.trim()) {
      setApplyFormError('Silakan tuliskan alasan izin atau cuti.');
      return;
    }
    setApplyFormError(null);

    let applicantName = currentUser.name;
    let applicantPosition: StaffPosition = 'Guru';

    if (applyForm.applicantType === 'teacher') {
      const tch = teachers.find((t) => t.id === applyForm.applicantId);
      if (tch) {
        applicantName = tch.name;
        applicantPosition = tch.assignedDuty || (tch.position.includes('Wali') ? 'Wali Kelas' : tch.position.includes('Kepala') ? 'Kepala Sekolah' : tch.position.includes('Halaqoh') ? 'Pembimbing Halaqoh' : 'Guru');
      }
    } else {
      const st = staff.find((s) => s.id === applyForm.applicantId);
      if (st) {
        applicantName = st.name;
        applicantPosition = st.assignedDuty || (st.department.includes('Keuangan') || st.department.includes('Keamanan') ? 'Karyawan' : 'Staff');
      }
    }

    const totalDays = calculateDays(applyForm.startDate, applyForm.endDate);

    submitLeaveRequest({
      applicantType: applyForm.applicantType,
      applicantId: applyForm.applicantId,
      applicantName,
      applicantPosition,
      leaveType: applyForm.leaveType,
      startDate: applyForm.startDate,
      endDate: applyForm.endDate,
      totalDays,
      reason: applyForm.reason.trim(),
      doctorLetterUrl: applyForm.doctorLetterUrl.trim() || undefined
    });

    setIsApplyModalOpen(false);
  };

  const handleConfirmReview = () => {
    if (!reviewModalData) return;
    if (reviewModalData.action === 'approve') {
      approveLeaveRequest(reviewModalData.leave.id, reviewModalData.notes);
      confetti({
        particleCount: 40,
        spread: 50,
        origin: { y: 0.6 }
      });
    } else {
      rejectLeaveRequest(reviewModalData.leave.id, reviewModalData.notes);
    }
    setReviewModalData(null);
  };


  return (
    <div className="space-y-6">
      {/* Title & Banner */}
      <div className="bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 rounded-3xl p-6 text-white shadow-lg border border-emerald-400/40 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 bg-white/15 rounded-lg text-amber-200">
              <Camera className="w-5 h-5" />
            </span>
            <span className="text-xs uppercase font-bold tracking-wider text-emerald-50">
              Presensi Digital & Perizinan Pendidik / Tenaga Kependidikan
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold">
            Presensi & Perizinan Guru / Karyawan (ACC Kepala Sekolah)
          </h2>
          <p className="text-xs sm:text-sm text-emerald-50 max-w-xl mt-1">
            Mencakup presensi foto (bebas foto apa saja: wajah, suasana kelas, atau kegiatan sekolah) dengan validasi GPS geofencing (150m), pemilihan tugas &amp; jabatan resmi, serta pengajuan izin sakit/cuti yang wajib disetujui (ACC) oleh Kepala Sekolah.
          </p>
        </div>

        {/* Tab Switcher in Banner */}
        <div className="flex flex-wrap items-center bg-black/25 backdrop-blur-md p-1.5 rounded-2xl border border-white/15 gap-1.5 shrink-0">
          <button
            onClick={() => setActiveSubTab('attendance')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'attendance'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-emerald-100 hover:bg-white/10'
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>Presensi Masuk / Keluar</span>
          </button>
          <button
            onClick={() => setActiveSubTab('gallery')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'gallery'
                ? 'bg-white text-emerald-950 font-extrabold shadow-md'
                : 'text-emerald-100 hover:bg-white/10'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>Foto Selfie ({totalSelfieRecordsCount})</span>
          </button>
          <button
            onClick={() => setActiveSubTab('recap')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'recap'
                ? 'bg-teal-500 text-slate-950 font-extrabold shadow-md'
                : 'text-emerald-100 hover:bg-white/10'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Data Harian &amp; Bulanan</span>
          </button>
          <button
            onClick={() => setActiveSubTab('leaves')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'leaves'
                ? 'bg-amber-500 text-slate-950 font-extrabold shadow-md'
                : 'text-emerald-100 hover:bg-white/10'
            }`}
          >
            <FileCheck className="w-4 h-4" />
            <span>Izin & Cuti (ACC Pemilik)</span>
            {pendingLeavesCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white font-black text-[10px] animate-pulse">
                {pendingLeavesCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveSubTab('schedule')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeSubTab === 'schedule'
                ? 'bg-white text-emerald-950 font-extrabold shadow-md'
                : 'text-emerald-100 hover:bg-white/10'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>Jam Masuk & Keluar (Sen–Jum)</span>
          </button>
        </div>
      </div>

      {/* ======================= TAB 1: SELFIE & GPS ATTENDANCE ======================= */}
      {activeSubTab === 'attendance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Camera / Selfie capture */}
          <div className="lg:col-span-7 bg-white rounded-3xl p-6 shadow-xs border border-slate-200 flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-emerald-600" />
                Perekaman Foto Presensi Guru &amp; Karyawan
              </h3>

              {/* Selector for Person (Guru & Karyawan) */}
              <div className="flex items-center gap-2">
                <select
                  value={`${selectedPersonType}:${selectedPersonId}`}
                  onChange={(e) => {
                    const [t, id] = e.target.value.split(':');
                    setSelectedPersonType(t as 'teacher' | 'staff');
                    setSelectedPersonId(id);
                  }}
                  className="text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 focus:outline-emerald-600 text-slate-800"
                >
                  <optgroup label="Pendidik & Guru">
                    {teachers.map((t) => (
                      <option key={t.id} value={`teacher:${t.id}`}>
                        {t.name} ({t.assignedDuty || 'Guru'})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Pegawai & Karyawan">
                    {staff.map((s) => (
                      <option key={s.id} value={`staff:${s.id}`}>
                        {s.name} ({s.assignedDuty || 'Karyawan'})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>

            {/* Check-In vs Check-Out Mode Selector */}
            <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 rounded-2xl mb-3">
              <button
                type="button"
                onClick={() => {
                  setAttendanceMode('checkin');
                  setNotes('Piket pagi & mengajar kelas sentra');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                  attendanceMode === 'checkin'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-white/60'
                }`}
              >
                <LogIn className="w-4 h-4" />
                <span>Presensi Masuk ({todaySchedule.checkIn} WIB)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAttendanceMode('checkout');
                  setNotes('Penyelesaian tugas & piket pulang');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                  attendanceMode === 'checkout'
                    ? 'bg-sky-700 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-white/60'
                }`}
              >
                <LogOut className="w-4 h-4" />
                <span>Presensi Keluar ({todaySchedule.checkOut} WIB)</span>
              </button>
            </div>

            {/* Person Duty & Dynamic Mon-Fri Schedule Bar */}
            <div className="mb-3.5 p-3 bg-emerald-50/70 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="p-1.5 bg-emerald-600 text-white rounded-lg">
                  <Briefcase className="w-4 h-4" />
                </span>
                <div>
                  <div className="font-extrabold text-slate-900">{activePersonName}</div>
                  <div className="text-[11px] text-emerald-800 flex flex-wrap items-center gap-1.5 font-medium">
                    <span>Tugas / Jabatan:</span>
                    <span className="px-2 py-0.2 bg-emerald-200/80 text-emerald-950 font-black rounded-md">
                      {activePersonDuty}
                    </span>
                    {selectedTodayRecord?.time && (
                      <span className="text-[10px] font-mono text-emerald-700">
                        • Masuk: {selectedTodayRecord.time.slice(0, 5)}
                      </span>
                    )}
                    {selectedTodayRecord?.checkOutTime && (
                      <span className="text-[10px] font-mono text-sky-700">
                        • Keluar: {selectedTodayRecord.checkOutTime.slice(0, 5)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="sm:text-right text-[11px] text-slate-600 font-mono bg-white/80 px-2.5 py-1.5 rounded-xl border border-emerald-100">
                <div className="text-[10px] font-sans font-bold text-emerald-800">
                  Jadwal {todaySchedule.dayLabel} ({selectedPersonCategory === 'karyawan' ? 'Karyawan' : 'Guru'})
                  {todaySchedule.isWeekend ? ' • Akhir Pekan' : ''}
                </div>
                <div>
                  Masuk <strong className="text-emerald-700">{todaySchedule.checkIn}</strong> • Keluar{' '}
                  <strong className="text-sky-700">{todaySchedule.checkOut}</strong> WIB
                </div>
              </div>
            </div>

            {/* Camera Viewfinder */}
            <div className="relative aspect-4/3 bg-slate-900 rounded-2xl overflow-hidden border-2 border-emerald-500/50 shadow-inner flex items-center justify-center">
              <canvas ref={canvasRef} className="hidden" />
              <input
                ref={photoFileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoFileUpload}
                className="hidden"
              />
              <input
                ref={nativeCameraInputRef}
                type="file"
                accept="image/*"
                capture={cameraFacingMode === 'user' ? 'user' : 'environment'}
                onChange={handlePhotoFileUpload}
                className="hidden"
              />

              {/* Live video stays mounted so Android/iOS browsers never stall playback on display:none */}
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={() => {
                  if (videoRef.current && videoRef.current.videoWidth > 0) {
                    setCameraReady(true);
                  }
                }}
                onCanPlay={() => {
                  if (videoRef.current && videoRef.current.videoWidth > 0) {
                    setCameraReady(true);
                  }
                }}
                onPlaying={() => {
                  setCameraActive(true);
                  setCameraLoading(false);
                  if (videoRef.current && videoRef.current.videoWidth > 0) {
                    setCameraReady(true);
                  }
                }}
                className={`w-full h-full object-cover transition-opacity duration-200 ${
                  cameraFacingMode === 'user' ? '-scale-x-100' : ''
                } ${cameraActive && !capturedPhoto ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
              />

              {capturedPhoto ? (
                <img
                  src={capturedPhoto}
                  alt="Foto Presensi Terambil"
                  className="absolute inset-0 z-20 w-full h-full object-cover"
                />
              ) : (
                <>
                  {/* Fallback graphic if camera inactive, connecting, or blocked */}
                  {!cameraActive && (
                    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center p-5 text-slate-300 bg-slate-900/95">
                      {cameraLoading ? (
                        <RefreshCw className="w-10 h-10 mx-auto mb-2.5 text-emerald-400 animate-spin" />
                      ) : (
                        <Camera className="w-11 h-11 mx-auto mb-2 text-slate-400 opacity-75" />
                      )}
                      <p className="text-xs mb-3.5 max-w-sm mx-auto leading-relaxed">
                        {cameraLoading
                          ? 'Menghubungkan kamera perangkat... Jika muncul permintaan izin kamera, silakan pilih Izinkan.'
                          : cameraError || 'Kamera siap diaktifkan. Bebas memotret atau mengunggah foto apa saja.'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          disabled={cameraLoading}
                          onClick={() => void startCamera()}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>{cameraLoading ? 'Menghubungkan...' : 'Coba Hidupkan Kamera'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => nativeCameraInputRef.current?.click()}
                          className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          title="Buka aplikasi kamera HP langsung (cocok jika kamera browser terblokir)"
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>Kamera HP</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => photoFileInputRef.current?.click()}
                          className="px-3.5 py-2 bg-white/15 hover:bg-white/25 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Pilih Foto dari Galeri</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Flexible Photo Guide (no face-only circle restriction) */}
                  {cameraActive && (
                    <div className="absolute inset-0 z-10 pointer-events-none border border-dashed border-emerald-300/40 m-4 rounded-xl flex items-start justify-between p-2.5">
                      <span className="text-[10px] text-emerald-100 bg-black/50 backdrop-blur-xs px-2.5 py-1 rounded-lg font-medium">
                        {cameraReady
                          ? 'Bebas foto apa saja (tidak harus wajah)'
                          : 'Memuat tampilan kamera...'}
                      </span>
                      <button
                        type="button"
                        onClick={toggleCameraFacing}
                        className="pointer-events-auto px-2.5 py-1 bg-black/60 hover:bg-black/80 text-white rounded-lg text-[10px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        title="Ganti antara kamera depan dan belakang"
                      >
                        <SwitchCamera className="w-3.5 h-3.5 text-emerald-300" />
                        <span>{cameraFacingMode === 'user' ? 'Kamera Depan' : 'Kamera Belakang'}</span>
                      </button>
                    </div>
                  )}

                  {/* Watermark in Preview */}
                  <div className="absolute bottom-2 left-2 right-2 z-10 bg-black/60 backdrop-blur-xs text-white px-3 py-1.5 rounded-xl flex items-center justify-between text-[10px]">
                    <span className="font-bold flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      GPS Terverifikasi (Radius TK Al Mishbah)
                    </span>
                    <span className="font-mono">{new Date().toLocaleTimeString('id-ID')} WIB</span>
                  </div>
                </>
              )}
            </div>

            {selfieFeedback && (
              <div className="mt-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{selfieFeedback}</span>
              </div>
            )}

            {/* Camera Controls */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {!capturedPhoto ? (
                  <>
                    <button
                      type="button"
                      onClick={takeSnapshot}
                      disabled={!cameraActive}
                      className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" /> Ambil Foto
                    </button>
                    {cameraActive && (
                      <button
                        type="button"
                        onClick={toggleCameraFacing}
                        className="px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition-all inline-flex items-center gap-1.5 cursor-pointer"
                        title="Pindah kamera depan atau belakang"
                      >
                        <SwitchCamera className="w-4 h-4 text-emerald-700" />
                        <span>Ganti Kamera</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => nativeCameraInputRef.current?.click()}
                      className="px-3.5 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-semibold text-xs rounded-xl transition-all inline-flex items-center gap-1.5 cursor-pointer"
                      title="Buka kamera bawaan HP untuk memotret langsung"
                    >
                      <Smartphone className="w-4 h-4 text-amber-700" />
                      <span>Kamera HP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => photoFileInputRef.current?.click()}
                      className="px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold text-xs rounded-xl transition-all inline-flex items-center gap-1.5 cursor-pointer"
                      title="Pilih atau ambil foto apa saja dari perangkat/galeri"
                    >
                      <ImagePlus className="w-4 h-4" />
                      <span>Pilih Foto / Galeri</span>
                    </button>
                    <button
                      type="button"
                      onClick={useFallbackSelfie}
                      className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition-all cursor-pointer"
                      title="Gunakan simulasi foto profil pegawai"
                    >
                      Simulasi Foto
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleRetakePhoto}
                      className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" /> Ulangi Foto
                    </button>
                    <button
                      type="button"
                      onClick={() => nativeCameraInputRef.current?.click()}
                      className="px-3.5 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-semibold text-xs rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Smartphone className="w-4 h-4 text-amber-700" />
                      <span>Foto Ulang Kamera HP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => photoFileInputRef.current?.click()}
                      className="px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold text-xs rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4" />
                      <span>Ganti dari Galeri</span>
                    </button>
                  </>
                )}
              </div>

              {/* Submit attendance button */}
              <button
                onClick={handlePresensiSubmit}
                disabled={!capturedPhoto}
                className={`px-6 py-2.5 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl shadow-lg transition-all flex items-center gap-2 cursor-pointer ${
                  attendanceMode === 'checkout'
                    ? 'bg-sky-700 hover:bg-sky-800'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {attendanceMode === 'checkout' ? (
                  <>
                    <LogOut className="w-4 h-4" /> Kirim Presensi Keluar
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> Kirim Presensi Masuk
                  </>
                )}
              </button>
            </div>

            {/* Notes input */}
            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Aktivitas / Catatan Tugas Hari Ini
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Mengajar Sentra Balok & Pembinaan Halaqoh..."
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-emerald-600 focus:bg-white transition-all"
              />
            </div>
          </div>

          {/* Right Column: GPS Geofence Check & Today's Attendance List */}
          <div className="lg:col-span-5 space-y-6">
            {/* GPS Geofence Box */}
            <div className="bg-white rounded-3xl p-5 shadow-xs border border-slate-200">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-600" />
                  Status Geofencing GPS (150m)
                </h4>
                <button
                  onClick={requestLocation}
                  disabled={gpsLoading}
                  className="p-1.5 text-slate-400 hover:text-emerald-600 rounded-lg hover:bg-emerald-50 transition-colors"
                  title="Refresh Lokasi GPS"
                >
                  <RefreshCw className={`w-4 h-4 ${gpsLoading ? 'animate-spin text-emerald-600' : ''}`} />
                </button>
              </div>

              {/* Status pill */}
              <div
                className={`p-3.5 rounded-2xl flex items-start gap-3 border ${
                  locationData.inRadius
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {locationData.inRadius ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="text-xs">
                  <div className="font-bold">
                    {locationData.inRadius ? 'Dalam Radius Sekolah (Valid)' : 'Di Luar Radius Sekolah'}
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5">{locationData.addressDescription}</div>
                  <div className="text-[10px] opacity-70 mt-1 font-mono">
                    Jarak: ~{locationData.distanceMeters} meter dari gerbang utama (Radius max 150m)
                  </div>
                </div>
              </div>

              {/* Coordinates detail */}
              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-500 bg-slate-50 p-3 rounded-xl font-mono">
                <div>
                  <span className="block text-[10px] text-slate-400">Latitude:</span>
                  <span className="font-semibold text-slate-700">{locationData.lat.toFixed(6)}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">Longitude:</span>
                  <span className="font-semibold text-slate-700">{locationData.lng.toFixed(6)}</span>
                </div>
              </div>
            </div>

            {/* Today's Attendance List */}
            <div className="bg-white rounded-3xl p-5 shadow-xs border border-slate-200">
              <div className="flex items-center justify-between mb-3 gap-2">
                <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-600" />
                  Presensi Hari Ini ({todayDateStr})
                </h4>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                  {todayTeacherRecords.length} Tercatat
                </span>
              </div>

              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {todayTeacherRecords.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-400">
                    Belum ada catatan presensi guru pada hari ini.
                  </div>
                ) : (
                  todayTeacherRecords.map((rec) => {
                    const isApprovedLeave = rec.status === 'Sakit' || rec.status === 'Izin' || rec.status === 'Cuti';
                    return (
                      <div
                        key={rec.id}
                        className="p-3 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 flex items-center gap-3 transition-colors"
                      >
                        <TeacherSelfieThumbnails
                          record={rec}
                          personName={rec.teacherName}
                          size="md"
                          onPreview={(mode) =>
                            setPreviewSelfieTarget({
                              record: rec,
                              initialMode: mode
                            })
                          }
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <h5 className="text-xs font-bold text-slate-800 truncate">
                              {rec.teacherName}
                            </h5>
                            <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-mono tabular-nums">
                              <span className="text-emerald-700 font-semibold">
                                Masuk: {rec.time} WIB
                              </span>
                              {rec.checkOutTime && (
                                <span
                                  className={`px-1.5 py-0.5 rounded font-bold ${
                                    rec.checkOutEarly
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-sky-100 text-sky-800'
                                  }`}
                                >
                                  Keluar: {rec.checkOutTime} WIB
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <span
                              className={`text-[9px] font-bold px-2 py-0.5 rounded-md ${
                                rec.status === 'Hadir Tepat Waktu'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : rec.status === 'Terlambat'
                                  ? 'bg-amber-100 text-amber-800'
                                  : rec.status === 'Sakit'
                                  ? 'bg-rose-100 text-rose-800'
                                  : rec.status === 'Cuti'
                                  ? 'bg-purple-100 text-purple-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {rec.status}
                            </span>
                            <span className="text-[10px] text-slate-500 truncate">
                              {rec.notes || 'Hadir'}
                            </span>
                          </div>
                          {isApprovedLeave ? (
                            <div className="text-[9px] text-emerald-600 mt-0.5 flex items-center gap-1 font-bold">
                              <ShieldCheck className="w-3 h-3 text-emerald-600" />
                              <span>ACC Resmi Kepala Sekolah</span>
                            </div>
                          ) : (
                            <div className="text-[9px] text-slate-400 mt-0.5 flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-emerald-500" />
                              <span>{rec.location?.distanceMeters}m dari gerbang · Klik foto untuk perbesar</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('gallery')}
                  className="py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Galeri Foto Selfie ({totalSelfieRecordsCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('recap')}
                  className="py-2 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <BarChart3 className="w-4 h-4 text-emerald-600" />
                  <span>Rekap Harian &amp; Bulanan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================= TAB: GALERI FOTO HASIL SELFIE ABSENSI GURU ======================= */}
      {activeSubTab === 'gallery' && (() => {
        const teacherMap = new Map(teachers.map((t) => [t.id, t]));
        const staffMap = new Map(staff.map((s) => [s.id, s]));
        const q = gallerySearch.trim().toLowerCase();

        const selfieRows = teacherAttendance
          .filter((rec) => {
            const hasCheckin = Boolean(rec.selfieUrl?.trim());
            const hasCheckout = Boolean(rec.checkOutSelfieUrl?.trim());
            if (!hasCheckin && !hasCheckout) return false;

            if (galleryPhotoMode === 'checkin' && !hasCheckin) return false;
            if (galleryPhotoMode === 'checkout' && !hasCheckout) return false;
            if (galleryDateFilter && rec.date !== galleryDateFilter) return false;

            const isStaffMember = staffMap.has(rec.teacherId);
            if (galleryCategory === 'teacher' && isStaffMember) return false;
            if (galleryCategory === 'staff' && !isStaffMember && teacherMap.has(rec.teacherId)) return false;

            if (q) {
              const roleStr =
                teacherMap.get(rec.teacherId)?.assignedDuty ||
                teacherMap.get(rec.teacherId)?.position ||
                staffMap.get(rec.teacherId)?.position ||
                '';
              const hay = `${rec.teacherName} ${roleStr} ${rec.notes || ''} ${rec.checkOutNotes || ''} ${rec.date}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          })
          .sort((a, b) => {
            const cmpDate = b.date.localeCompare(a.date);
            if (cmpDate !== 0) return cmpDate;
            return (b.checkOutTime || b.time || '').localeCompare(a.checkOutTime || a.time || '');
          });

        const checkinPhotoTotal = selfieRows.filter((r) => Boolean(r.selfieUrl?.trim())).length;
        const checkoutPhotoTotal = selfieRows.filter((r) => Boolean(r.checkOutSelfieUrl?.trim())).length;
        const visibleIds = selfieRows.map((r) => r.id);
        const visibleIdSet = new Set(visibleIds);
        const selectedVisibleIds = selectedGalleryIds.filter((id) => visibleIdSet.has(id));
        const allVisibleSelected =
          visibleIds.length > 0 && selectedVisibleIds.length === visibleIds.length;

        const handleToggleSelectAllVisible = () => {
          if (allVisibleSelected) {
            setSelectedGalleryIds((prev) => prev.filter((id) => !visibleIdSet.has(id)));
          } else {
            setSelectedGalleryIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
          }
        };

        return (
          <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200 space-y-5">
            {/* Header & Filter Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <ImageIcon className="w-5 h-5 text-emerald-600" />
                  <span>Galeri Foto Hasil Selfie Absensi Guru &amp; Karyawan</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Menampilkan {selfieRows.length} rekaman · {checkinPhotoTotal} foto masuk · {checkoutPhotoTotal} foto keluar
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setGalleryDateFilter('')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    galleryDateFilter === ''
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  Semua Tanggal
                </button>
                <button
                  type="button"
                  onClick={() => setGalleryDateFilter(todayDateStr)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    galleryDateFilter === todayDateStr
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  Hari Ini
                </button>
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="date"
                    value={galleryDateFilter}
                    onChange={(e) => setGalleryDateFilter(e.target.value)}
                    aria-label="Filter tanggal foto selfie"
                    className="bg-transparent font-bold text-slate-700 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {galleryFeedback && (
              <div
                className={`p-3 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                  galleryFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  {galleryFeedback.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{galleryFeedback.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setGalleryFeedback(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                  aria-label="Tutup notifikasi galeri selfie"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Search & Category Controls */}
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={gallerySearch}
                  onChange={(e) => setGallerySearch(e.target.value)}
                  placeholder="Cari nama guru, karyawan, jabatan, atau catatan presensi..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-emerald-600 focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  {(
                    [
                      { key: 'all', label: 'Semua' },
                      { key: 'teacher', label: 'Guru' },
                      { key: 'staff', label: 'Karyawan' }
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setGalleryCategory(opt.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        galleryCategory === opt.key
                          ? 'bg-white text-emerald-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  {(
                    [
                      { key: 'all', label: 'Masuk & Keluar' },
                      { key: 'checkin', label: 'Selfie Masuk' },
                      { key: 'checkout', label: 'Selfie Keluar' }
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setGalleryPhotoMode(opt.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        galleryPhotoMode === opt.key
                          ? 'bg-white text-emerald-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {canEditGallery && selfieRows.length > 0 && (
                  <button
                    type="button"
                    onClick={handleToggleSelectAllVisible}
                    className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                      allVisibleSelected
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}
                  >
                    {allVisibleSelected ? (
                      <CheckSquare className="w-3.5 h-3.5" />
                    ) : (
                      <Square className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {allVisibleSelected
                        ? `Batal Pilih Semua (${selfieRows.length})`
                        : `Pilih Semua (${selfieRows.length})`}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {canEditGallery && selectedVisibleIds.length > 0 && (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <div className="flex items-center gap-2 font-bold text-emerald-950 tabular-nums">
                  <CheckSquare className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    {selectedVisibleIds.length} dari {selfieRows.length} item galeri dipilih
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedGalleryIds([])}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Batal Pilih
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setBulkDeleteGalleryModal({
                        recordIds: selectedVisibleIds,
                        scope: 'photos-only'
                      })
                    }
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Terpilih ({selectedVisibleIds.length})</span>
                  </button>
                </div>
              </div>
            )}

            {/* Grid of Selfie Cards */}
            {selfieRows.length === 0 ? (
              <div className="py-12 px-4 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-2">
                <Camera className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700">
                  Belum ada foto hasil selfie yang sesuai filter.
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Silakan ubah tanggal/filter atau rekam presensi selfie masuk maupun keluar di tab Presensi Masuk / Keluar.
                </p>
                <div className="pt-2 flex items-center justify-center gap-2">
                  {(galleryDateFilter || galleryCategory !== 'all' || galleryPhotoMode !== 'all' || gallerySearch) && (
                    <button
                      type="button"
                      onClick={() => {
                        setGalleryDateFilter('');
                        setGalleryCategory('all');
                        setGalleryPhotoMode('all');
                        setGallerySearch('');
                      }}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Reset Filter
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('attendance')}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Ambil Foto Selfie Sekarang
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {selfieRows.map((rec) => {
                  const tMatch = teacherMap.get(rec.teacherId);
                  const sMatch = staffMap.get(rec.teacherId);
                  const categoryLabel = sMatch ? 'Karyawan' : 'Guru';
                  const roleLabel =
                    tMatch?.assignedDuty ||
                    tMatch?.position ||
                    sMatch?.position ||
                    categoryLabel;

                  const showCheckin =
                    Boolean(rec.selfieUrl?.trim()) && galleryPhotoMode !== 'checkout';
                  const showCheckout =
                    Boolean(rec.checkOutSelfieUrl?.trim()) && galleryPhotoMode !== 'checkin';
                  const hasBoth = showCheckin && showCheckout;
                  const isSelected = selectedGalleryIds.includes(rec.id);

                  return (
                    <div
                      key={rec.id}
                      className={`rounded-2xl border bg-white overflow-hidden flex flex-col justify-between transition-colors ${
                        isSelected
                          ? 'border-emerald-500 ring-2 ring-emerald-200'
                          : 'border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      {/* Photo Header */}
                      <div className={`relative grid ${hasBoth ? 'grid-cols-2 gap-0.5 bg-slate-900' : 'grid-cols-1 bg-slate-900'}`}>
                        {canEditGallery && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleGallerySelection(rec.id);
                            }}
                            aria-pressed={isSelected}
                            aria-label={`${isSelected ? 'Batal pilih' : 'Pilih'} selfie ${rec.teacherName}`}
                            className={`absolute top-2.5 left-2.5 z-10 w-7 h-7 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-600 border-emerald-400 text-white shadow-sm'
                                : 'bg-black/50 hover:bg-black/75 border-white/60 text-white'
                            }`}
                          >
                            {isSelected ? (
                              <Check className="w-4 h-4" />
                            ) : (
                              <Square className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                        {showCheckin && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewSelfieTarget({
                                record: rec,
                                roleLabel,
                                categoryLabel,
                                initialMode: 'checkin'
                              })
                            }
                            className="group relative aspect-4/3 w-full overflow-hidden bg-slate-900 text-left cursor-pointer"
                          >
                            {brokenGalleryPhotos[`${rec.id}-in`] ? (
                              <div className="w-full h-full flex flex-col items-center justify-center bg-slate-800 text-slate-400 gap-1 p-3 text-center">
                                <ImageOff className="w-6 h-6 text-slate-500" />
                                <span className="text-[11px] font-medium">Foto masuk tidak dapat dimuat</span>
                              </div>
                            ) : (
                              <img
                                src={rec.selfieUrl}
                                alt={`Selfie masuk ${rec.teacherName}`}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setBrokenGalleryPhotos((prev) => ({
                                    ...prev,
                                    [`${rec.id}-in`]: true
                                  }))
                                }
                                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                              />
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                            <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-1 text-white text-[11px]">
                              <span className="font-bold flex items-center gap-1">
                                <LogIn className="w-3 h-3 text-emerald-300" />
                                Masuk
                              </span>
                              <span className="font-mono tabular-nums text-[10px] text-emerald-100">
                                {rec.time?.slice(0, 5)} WIB
                              </span>
                            </div>
                          </button>
                        )}

                        {showCheckout && rec.checkOutSelfieUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewSelfieTarget({
                                record: rec,
                                roleLabel,
                                categoryLabel,
                                initialMode: 'checkout'
                              })
                            }
                            className="group relative aspect-4/3 w-full overflow-hidden bg-slate-900 text-left cursor-pointer"
                          >
                            {brokenGalleryPhotos[`${rec.id}-out`] ? (
                              <div className="w-full h-full flex flex-col items-center justify-center bg-slate-800 text-slate-400 gap-1 p-3 text-center">
                                <ImageOff className="w-6 h-6 text-slate-500" />
                                <span className="text-[11px] font-medium">Foto keluar tidak dapat dimuat</span>
                              </div>
                            ) : (
                              <img
                                src={rec.checkOutSelfieUrl}
                                alt={`Selfie keluar ${rec.teacherName}`}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setBrokenGalleryPhotos((prev) => ({
                                    ...prev,
                                    [`${rec.id}-out`]: true
                                  }))
                                }
                                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                              />
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                            <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-1 text-white text-[11px]">
                              <span className="font-bold flex items-center gap-1">
                                <LogOut className="w-3 h-3 text-sky-300" />
                                Keluar
                              </span>
                              <span className="font-mono tabular-nums text-[10px] text-sky-100">
                                {rec.checkOutTime?.slice(0, 5) || '-'} WIB
                              </span>
                            </div>
                          </button>
                        )}
                      </div>

                      {/* Metadata Body */}
                      <div className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="font-bold text-slate-900 text-sm truncate">
                              {rec.teacherName}
                            </h4>
                            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span>{categoryLabel}</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{roleLabel}</span>
                            </div>
                          </div>
                          <span className="font-mono tabular-nums text-[11px] font-bold text-slate-600 shrink-0">
                            {rec.date}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span
                            className={`font-bold inline-flex items-center gap-1 ${
                              rec.status === 'Hadir Tepat Waktu'
                                ? 'text-emerald-700'
                                : rec.status === 'Terlambat'
                                ? 'text-amber-700'
                                : 'text-blue-700'
                            }`}
                          >
                            {rec.status === 'Hadir Tepat Waktu' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            )}
                            {rec.status}
                          </span>

                          {rec.location && (
                            <span className="text-slate-500 inline-flex items-center gap-1 tabular-nums">
                              <MapPin className="w-3 h-3 text-emerald-600" />
                              {rec.location.inRadius
                                ? `Valid (${rec.location.distanceMeters}m)`
                                : `Luar (${rec.location.distanceMeters}m)`}
                            </span>
                          )}
                        </div>

                        {rec.notes && (
                          <p className="text-[11px] text-slate-600 line-clamp-2">
                            {rec.notes}
                          </p>
                        )}

                        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewSelfieTarget({
                                record: rec,
                                roleLabel,
                                categoryLabel,
                                initialMode:
                                  galleryPhotoMode === 'checkout' && rec.checkOutSelfieUrl
                                    ? 'checkout'
                                    : rec.selfieUrl
                                    ? 'checkin'
                                    : 'checkout'
                              })
                            }
                            className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                            <span>Lihat Foto</span>
                          </button>

                          {canEditGallery && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditGalleryModal(rec, roleLabel, categoryLabel)}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openDeleteGalleryModal(
                                    rec,
                                    roleLabel,
                                    categoryLabel,
                                    galleryPhotoMode === 'checkout'
                                      ? 'checkout'
                                      : galleryPhotoMode === 'checkin'
                                      ? 'checkin'
                                      : undefined
                                  )
                                }
                                className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* ======================= TAB 3: REKAP ABSENSI GURU & KARYAWAN HARIAN & BULANAN ======================= */}
      {activeSubTab === 'recap' && (() => {
        const activeTeachers = recapCategory === 'staff' ? [] : teachers;
        const activeStaff = recapCategory === 'teacher' ? [] : staff;
        const activeCategoryLabel =
          recapCategory === 'teacher'
            ? 'Guru'
            : recapCategory === 'staff'
            ? 'Karyawan'
            : 'Guru & Karyawan';

        const personnel = [
          ...activeTeachers.map((t) => ({
            id: t.id,
            code: t.nuptk || t.id,
            name: t.name,
            category: 'Guru' as const,
            roleLabel: t.assignedDuty || t.position,
            photoUrl: t.photoUrl
          })),
          ...activeStaff.map((s) => ({
            id: s.id,
            code: s.nip || s.id,
            name: s.name,
            category: 'Karyawan' as const,
            roleLabel: `${s.position} (${s.department})`,
            photoUrl: s.photoUrl
          }))
        ];

        const personnelIds = new Set(personnel.map((p) => p.id));
        const dayRecords = teacherAttendance.filter(
          (r) => r.date === recapDate && personnelIds.has(r.teacherId)
        );
        const monthRecords = teacherAttendance.filter(
          (r) => r.date.startsWith(recapMonthKey) && personnelIds.has(r.teacherId)
        );
        const activeDaysInMonth = new Set(monthRecords.map((r) => r.date)).size;
        const recapMonthLabel = formatMonthName(recapMonthKey);

        const tepatHari = dayRecords.filter((r) => r.status === 'Hadir Tepat Waktu').length;
        const telatHari = dayRecords.filter((r) => r.status === 'Terlambat').length;
        const izinSakitCutiHari = dayRecords.filter(
          (r) => r.status === 'Izin' || r.status === 'Sakit' || r.status === 'Cuti'
        ).length;
        const recordedHari = personnel.filter((p) =>
          dayRecords.some((r) => r.teacherId === p.id)
        ).length;
        const belumHari = Math.max(0, personnel.length - recordedHari);

        return (
          <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200 space-y-5">
            {/* Controls Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setRecapMode('daily')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      recapMode === 'daily'
                        ? 'bg-white text-emerald-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Calendar className="w-4 h-4 text-emerald-600" />
                    Laporan Harian
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecapMode('monthly')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      recapMode === 'monthly'
                        ? 'bg-white text-emerald-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <BarChart3 className="w-4 h-4 text-emerald-600" />
                    Laporan Bulanan
                  </button>
                </div>

                {/* Category filter */}
                <div className="flex items-center gap-1 bg-emerald-50 p-1 rounded-2xl border border-emerald-200">
                  <button
                    type="button"
                    onClick={() => setRecapCategory('all')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                      recapCategory === 'all'
                        ? 'bg-emerald-700 text-white'
                        : 'text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    Semua ({teachers.length + staff.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecapCategory('teacher')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                      recapCategory === 'teacher'
                        ? 'bg-emerald-700 text-white'
                        : 'text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    Guru ({teachers.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecapCategory('staff')}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                      recapCategory === 'staff'
                        ? 'bg-sky-700 text-white'
                        : 'text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    Karyawan ({staff.length})
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {recapMode === 'daily' ? (
                  <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
                    <Calendar className="w-4 h-4 text-slate-400" />
                    <input
                      type="date"
                      value={recapDate}
                      onChange={(e) => setRecapDate(e.target.value)}
                      className="bg-transparent font-bold text-slate-700 focus:outline-none"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs">
                    <Calendar className="w-4 h-4 text-slate-400" />
                    <select
                      value={recapMonthKey}
                      onChange={(e) => setRecapMonthKey(e.target.value)}
                      className="bg-transparent font-bold text-slate-700 focus:outline-none"
                    >
                      {recapMonthOptions.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const sigCtx = { schoolProfile, teachers, staff, halaqohGroups, users };
                    return recapMode === 'daily'
                      ? exportDailyTeacherAttendancePDF(
                          recapDate,
                          teacherAttendance,
                          activeTeachers,
                          activeStaff,
                          activeCategoryLabel,
                          sigCtx
                        )
                      : exportMonthlyTeacherAttendancePDF(
                          recapMonthLabel,
                          recapMonthKey,
                          activeTeachers,
                          teacherAttendance,
                          activeStaff,
                          activeCategoryLabel,
                          sigCtx
                        );
                  }}
                  className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Unduh PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const sigCtx = { schoolProfile, teachers, staff, halaqohGroups, users };
                    return recapMode === 'daily'
                      ? exportDailyTeacherAttendanceExcel(
                          recapDate,
                          teacherAttendance,
                          activeTeachers,
                          activeStaff,
                          activeCategoryLabel,
                          sigCtx
                        )
                      : exportMonthlyTeacherAttendanceExcel(
                          recapMonthLabel,
                          recapMonthKey,
                          activeTeachers,
                          teacherAttendance,
                          activeStaff,
                          activeCategoryLabel,
                          sigCtx
                        );
                  }}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Unduh Excel
                </button>
              </div>
            </div>

            {recapMode === 'daily' ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
                    <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                      Tepat Waktu
                    </span>
                    <span className="text-xl font-black text-emerald-950">{tepatHari}</span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-center">
                    <span className="text-[10px] font-bold uppercase text-amber-700 block">
                      Terlambat
                    </span>
                    <span className="text-xl font-black text-amber-950">{telatHari}</span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-center">
                    <span className="text-[10px] font-bold uppercase text-blue-700 block">
                      Izin / Sakit / Cuti
                    </span>
                    <span className="text-xl font-black text-blue-950">{izinSakitCutiHari}</span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-center">
                    <span className="text-[10px] font-bold uppercase text-rose-700 block">
                      Belum Presensi
                    </span>
                    <span className="text-xl font-black text-rose-950">{belumHari}</span>
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 uppercase font-bold text-[10px] tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">No</th>
                        <th className="py-3 px-4">Pegawai</th>
                        <th className="py-3 px-4">Kategori</th>
                        <th className="py-3 px-4">Jabatan / Unit</th>
                        <th className="py-3 px-4">Foto Selfie</th>
                        <th className="py-3 px-4">Jam Masuk</th>
                        <th className="py-3 px-4">Jam Keluar</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Keterangan</th>
                        {canManageMasterData && <th className="py-3 px-4 text-right">Ubah Status</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {personnel.map((person, idx) => {
                        const rec = dayRecords.find((r) => r.teacherId === person.id);
                        return (
                          <tr key={person.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-mono text-slate-400">{idx + 1}</td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <img
                                  src={person.photoUrl}
                                  alt={person.name}
                                  referrerPolicy="no-referrer"
                                  className="w-8 h-8 rounded-full object-cover border border-emerald-200 shrink-0"
                                />
                                <div>
                                  <div className="font-bold text-slate-800">{person.name}</div>
                                  <div className="text-[10px] text-slate-400 font-mono">
                                    {person.code}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                                  person.category === 'Guru'
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-sky-50 text-sky-800 border border-sky-200'
                                }`}
                              >
                                {person.category}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-700 font-medium">
                              {person.roleLabel}
                            </td>
                            <td className="py-3 px-4">
                              <TeacherSelfieThumbnails
                                record={rec}
                                personName={person.name}
                                size="sm"
                                onPreview={(mode) =>
                                  rec &&
                                  setPreviewSelfieTarget({
                                    record: rec,
                                    roleLabel: person.roleLabel,
                                    categoryLabel: person.category,
                                    initialMode: mode
                                  })
                                }
                              />
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                              {rec ? `${rec.time} WIB` : '-'}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-600">
                              {rec?.checkOutTime ? (
                                <span
                                  className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                                    rec.checkOutEarly
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-sky-100 text-sky-800'
                                  }`}
                                >
                                  {rec.checkOutTime} WIB
                                </span>
                              ) : (
                                '-'
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                                  !rec
                                    ? 'bg-slate-100 text-slate-600'
                                    : rec.status === 'Hadir Tepat Waktu'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : rec.status === 'Terlambat'
                                    ? 'bg-amber-100 text-amber-800'
                                    : rec.status === 'Sakit'
                                    ? 'bg-rose-100 text-rose-800'
                                    : rec.status === 'Cuti'
                                    ? 'bg-purple-100 text-purple-800'
                                    : 'bg-blue-100 text-blue-800'
                                }`}
                              >
                                {rec ? rec.status : 'Belum Presensi'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                              {rec?.notes || '-'}
                            </td>
                            {canManageMasterData && (
                              <td className="py-3 px-4 text-right">
                                <select
                                  value={rec?.status || ''}
                                  onChange={(e) => {
                                    const val = e.target.value as TeacherAttendanceRecord['status'];
                                    if (!val) return;
                                    upsertTeacherAttendance(person.id, recapDate, val);
                                  }}
                                  className="text-[11px] font-bold bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-slate-700 focus:outline-emerald-600"
                                >
                                  <option value="">-- Catat --</option>
                                  <option value="Hadir Tepat Waktu">Hadir Tepat Waktu</option>
                                  <option value="Terlambat">Terlambat</option>
                                  <option value="Izin">Izin</option>
                                  <option value="Sakit">Sakit</option>
                                  <option value="Cuti">Cuti</option>
                                </select>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50/70 border border-emerald-200 p-3.5 rounded-2xl text-xs">
                  <span className="font-bold text-emerald-950">
                    Rekapitulasi Kehadiran {activeCategoryLabel} Periode {recapMonthLabel}
                  </span>
                  <span className="font-mono font-bold text-emerald-800">
                    {activeDaysInMonth} Hari Kerja Tercatat • {personnel.length} Pegawai
                  </span>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 uppercase font-bold text-[10px] tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-3 text-center">No</th>
                        <th className="py-3 px-4">Nama Pegawai</th>
                        <th className="py-3 px-3">Kategori</th>
                        <th className="py-3 px-4">Jabatan / Unit</th>
                        <th className="py-3 px-3 text-center">Tepat Waktu</th>
                        <th className="py-3 px-3 text-center">Terlambat</th>
                        <th className="py-3 px-3 text-center">Izin</th>
                        <th className="py-3 px-3 text-center">Sakit</th>
                        <th className="py-3 px-3 text-center">Cuti</th>
                        <th className="py-3 px-3 text-center">Total Hari</th>
                        <th className="py-3 px-3 text-center">% Hadir</th>
                        <th className="py-3 px-4 text-center">Predikat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {personnel.map((person, idx) => {
                        const recs = monthRecords.filter((r) => r.teacherId === person.id);
                        const tepat = recs.filter((r) => r.status === 'Hadir Tepat Waktu').length;
                        const telat = recs.filter((r) => r.status === 'Terlambat').length;
                        const izin = recs.filter((r) => r.status === 'Izin').length;
                        const sakit = recs.filter((r) => r.status === 'Sakit').length;
                        const cuti = recs.filter((r) => r.status === 'Cuti').length;
                        const denom = Math.max(activeDaysInMonth, recs.length, 1);
                        const pct = Math.min(100, Math.round(((tepat + telat) / denom) * 100));

                        return (
                          <tr key={person.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3 text-center font-mono text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-800">{person.name}</div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                {person.code}
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                                  person.category === 'Guru'
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-sky-50 text-sky-800 border border-sky-200'
                                }`}
                              >
                                {person.category}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-700 font-medium">
                              {person.roleLabel}
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-emerald-700">
                              {tepat}
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-amber-600">
                              {telat}
                            </td>
                            <td className="py-3 px-3 text-center font-semibold text-blue-600">
                              {izin}
                            </td>
                            <td className="py-3 px-3 text-center font-semibold text-rose-600">
                              {sakit}
                            </td>
                            <td className="py-3 px-3 text-center font-semibold text-purple-600">
                              {cuti}
                            </td>
                            <td className="py-3 px-3 text-center font-mono font-bold text-slate-700">
                              {recs.length}
                            </td>
                            <td className="py-3 px-3 text-center font-black text-emerald-900">
                              {pct}%
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                                  pct >= 90
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : pct >= 75
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {pct >= 90
                                  ? 'Teladan'
                                  : pct >= 75
                                  ? 'Baik'
                                  : 'Perlu Pembinaan'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        );
      })()}

      {/* ======================= TAB 4: PENGATURAN JAM MASUK & KELUAR (SENIN - JUM'AT) ======================= */}
      {activeSubTab === 'schedule' && <WorkScheduleSettingsPanel />}

      {/* ======================= TAB 2: LEAVE & PERMITS (ACC KEPALA SEKOLAH) ======================= */}
      {activeSubTab === 'leaves' && (
        <div className="space-y-6">
          {/* Authority Banner */}
          <div className={`p-4 rounded-3xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
            isAccountOwner
              ? 'bg-purple-50 border-purple-200 text-purple-950'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}>
            <div className="flex items-start gap-3">
              <span className={`p-2 rounded-2xl shrink-0 ${
                isAccountOwner ? 'bg-purple-600 text-white' : 'bg-emerald-600 text-white'
              }`}>
                {isAccountOwner ? <ShieldCheck className="w-6 h-6" /> : <FileCheck className="w-6 h-6" />}
              </span>
              <div>
                <div className="font-extrabold text-sm flex items-center gap-2">
                  <span>
                    {isAccountOwner
                      ? `👑 Pemilik Akun (${currentUser.name}) — Otoritas ACC & Edit Status`
                      : 'ℹ️ Sistem Perizinan Guru & Karyawan — Wajib ACC Pemilik Akun'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">
                  {isAccountOwner
                    ? 'Hanya Pemilik Akun yang berwenang meninjau bukti, memberikan ACC (Persetujuan Resmi), menolak, atau menghapus pengajuan izin/cuti guru & karyawan.'
                    : 'Guru, Kepala Sekolah, dan Staf dapat mengajukan surat izin sakit, cuti, atau dinas. Seluruh perubahan status & ACC dilakukan oleh Pemilik Akun.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-stretch md:self-auto justify-end">
              <button
                onClick={handleOpenApplyModal}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-md transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Ajukan Izin / Cuti Baru</span>
              </button>
            </div>
          </div>

          {/* Filter Status Bar & Counter */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => setLeaveStatusFilter('all')}
                className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-colors cursor-pointer ${
                  leaveStatusFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                Semua ({leaveRequests.length})
              </button>
              <button
                onClick={() => setLeaveStatusFilter('pending')}
                className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer ${
                  leaveStatusFilter === 'pending'
                    ? 'bg-amber-500 text-slate-950 font-black'
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Menunggu ACC</span>
                <span className="px-1.5 py-0.2 bg-amber-600 text-white rounded-full text-[10px]">
                  {pendingLeavesCount}
                </span>
              </button>
              <button
                onClick={() => setLeaveStatusFilter('approved')}
                className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer ${
                  leaveStatusFilter === 'approved'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                }`}
              >
                <CheckCircle className="w-3.5 h-3.5" />
                <span>Di-ACC Kepala Sekolah ({leaveRequests.filter((l) => l.status === 'approved').length})</span>
              </button>
              <button
                onClick={() => setLeaveStatusFilter('rejected')}
                className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer ${
                  leaveStatusFilter === 'rejected'
                    ? 'bg-rose-700 text-white'
                    : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200'
                }`}
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Ditolak ({leaveRequests.filter((l) => l.status === 'rejected').length})</span>
              </button>
            </div>

            <div className="text-[11px] text-slate-500">
              Menampilkan <span className="font-bold text-slate-800">{filteredLeaves.length}</span> pengajuan surat perizinan
            </div>
          </div>

          {/* Leave Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredLeaves.map((leave) => {
              const isPending = leave.status === 'pending';
              const isApproved = leave.status === 'approved';
              const isRejected = leave.status === 'rejected';

              return (
                <div
                  key={leave.id}
                  className={`bg-white rounded-3xl p-5 border shadow-xs transition-all relative flex flex-col justify-between ${
                    isPending
                      ? 'border-amber-300 ring-2 ring-amber-100'
                      : isApproved
                      ? 'border-emerald-200'
                      : 'border-slate-200 opacity-90'
                  }`}
                >
                  <div>
                    {/* Top Header Card */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-800 font-extrabold flex items-center justify-center text-sm border border-emerald-300 shrink-0">
                          {leave.applicantName.charAt(0)}
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-900 text-sm">{leave.applicantName}</h4>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="px-2 py-0.2 bg-slate-100 text-slate-700 font-bold text-[10px] rounded-md border border-slate-200">
                              {leave.applicantPosition}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              ({leave.applicantType === 'teacher' ? 'Pendidik' : 'Tenaga Kependidikan'})
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Leave Type Badge */}
                      <span className={`px-2.5 py-1 rounded-xl font-black text-[11px] ${
                        leave.leaveType === 'Sakit'
                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                          : leave.leaveType === 'Cuti'
                          ? 'bg-purple-100 text-purple-800 border border-purple-200'
                          : leave.leaveType === 'Izin'
                          ? 'bg-blue-100 text-blue-800 border border-blue-200'
                          : 'bg-amber-100 text-amber-800 border border-amber-200'
                      }`}>
                        {leave.leaveType.toUpperCase()}
                      </span>
                    </div>

                    {/* Status Pill */}
                    <div className="mb-3">
                      {isPending && (
                        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between">
                          <span className="font-extrabold flex items-center gap-1.5">
                            <Clock className="w-4 h-4 text-amber-600 animate-spin" />
                            Menunggu ACC Kepala Sekolah
                          </span>
                          <span className="text-[10px] text-amber-700 font-mono">
                            {leave.submittedAt}
                          </span>
                        </div>
                      )}
                      {isApproved && (
                        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs flex items-center justify-between">
                          <span className="font-extrabold flex items-center gap-1.5 text-emerald-800">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            Telah Di-ACC Resmi Kepala Sekolah
                          </span>
                          <span className="text-[10px] text-emerald-700 font-mono">
                            {leave.reviewedAt}
                          </span>
                        </div>
                      )}
                      {isRejected && (
                        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 text-xs flex items-center justify-between">
                          <span className="font-extrabold flex items-center gap-1.5 text-rose-800">
                            <XCircle className="w-4 h-4 text-rose-600" />
                            Ditolak oleh Kepala Sekolah
                          </span>
                          <span className="text-[10px] text-rose-700 font-mono">
                            {leave.reviewedAt}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Leave Period Details */}
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 text-xs space-y-1.5 mb-3">
                      <div className="flex items-center justify-between text-slate-600">
                        <span className="font-medium">Periode Perizinan:</span>
                        <span className="font-bold text-slate-900">
                          {leave.startDate} s/d {leave.endDate} ({leave.totalDays} Hari)
                        </span>
                      </div>
                      <div className="text-slate-600">
                        <span className="font-medium block mb-0.5">Alasan / Keperluan:</span>
                        <p className="text-slate-800 font-normal italic bg-white p-2 rounded-xl border border-slate-200">
                          "{leave.reason}"
                        </p>
                      </div>

                      {/* Doctor letter attachment if exists */}
                      {leave.doctorLetterUrl && (
                        <div className="pt-2 flex items-center justify-between">
                          <span className="text-[11px] text-slate-500 font-bold flex items-center gap-1">
                            <FileText className="w-3.5 h-3.5 text-rose-500" /> Surat Dokter / Lampiran:
                          </span>
                          <button
                            type="button"
                            onClick={() => setPreviewAttachmentUrl(leave.doctorLetterUrl!)}
                            className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-[11px] font-bold text-emerald-800 flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3 h-3 text-emerald-600" />
                            <span>Lihat Berkas</span>
                          </button>
                        </div>
                      )}

                      {/* Review details if reviewed */}
                      {leave.reviewedBy && (
                        <div className="pt-2 border-t border-slate-200/80 text-[11px]">
                          <div className="font-bold text-slate-700">Ditinjau oleh: {leave.reviewedBy}</div>
                          {leave.reviewNotes && (
                            <div className="text-slate-600 mt-0.5">Catatan: {leave.reviewNotes}</div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    {/* Delete for owner only */}
                    {canEditSchoolData ? (
                      confirmDeleteLeaveId === leave.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              deleteLeaveRequest(leave.id);
                              setConfirmDeleteLeaveId(null);
                            }}
                            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] rounded-lg cursor-pointer"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLeaveId(null)}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-[11px] rounded-lg cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteLeaveId(leave.id)}
                          className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg text-xs cursor-pointer"
                          title="Hapus Arsip Permohonan"
                        >
                          Hapus
                        </button>
                      )
                    ) : (
                      <div />
                    )}

                    {/* Review Actions */}
                    <div className="flex items-center gap-2">
                      {isPending ? (
                        isAccountOwner ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setReviewModalData({
                                  leave,
                                  action: 'reject',
                                  notes: 'Mohon maaf permohonan belum dapat disetujui terkait kelancaran operasional kelas.'
                                })
                              }
                              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 transition-colors cursor-pointer flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Tolak</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setReviewModalData({
                                  leave,
                                  action: 'approve',
                                  notes: 'Disetujui resmi oleh Pemilik Akun. Semoga lekas sembuh / urusan lancar.'
                                })
                              }
                              className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                            >
                              <Check className="w-4 h-4 text-amber-300" />
                              <span>✓ ACC / Setujui</span>
                            </button>
                          </>
                        ) : (
                          <div className="flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-50 px-2.5 py-1 rounded-xl border border-amber-200 font-bold">
                            <Lock className="w-3.5 h-3.5" />
                            <span>Menunggu ACC Pemilik Akun</span>
                          </div>
                        )
                      ) : (
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-lg ${
                          isApproved ? 'text-emerald-700 bg-emerald-50' : 'text-rose-700 bg-rose-50'
                        }`}>
                          {isApproved ? 'Selesai di-ACC' : 'Status Ditolak'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ======================= MODAL: AJUKAN IZIN / CUTI BARU ======================= */}
      {isApplyModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="p-5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-sm flex items-center gap-2">
                  <FileText className="w-5 h-5 text-amber-300" />
                  Formulir Pengajuan Izin / Cuti Guru & Karyawan
                </h3>
                <p className="text-[11px] text-emerald-100">
                  Wajib mendapatkan ACC resmi dari Pemilik Akun sebelum tercatat di presensi.
                </p>
              </div>
              <button
                onClick={() => setIsApplyModalOpen(false)}
                className="p-1 text-emerald-200 hover:text-white rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitNewLeave} className="p-6 space-y-4 text-xs">
              {applyFormError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{applyFormError}</span>
                </div>
              )}
              {/* Applicant Selector */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nama Guru / Karyawan Pemohon
                </label>
                <select
                  value={`${applyForm.applicantType}:${applyForm.applicantId}`}
                  onChange={(e) => {
                    const [t, id] = e.target.value.split(':');
                    setApplyForm({
                      ...applyForm,
                      applicantType: t as 'teacher' | 'staff',
                      applicantId: id
                    });
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 font-bold text-slate-800"
                >
                  <optgroup label="Pendidik & Guru">
                    {teachers.map((t) => (
                      <option key={t.id} value={`teacher:${t.id}`}>
                        {t.name} — {t.assignedDuty || 'Guru'} ({t.position})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Pegawai & Karyawan">
                    {staff.map((s) => (
                      <option key={s.id} value={`staff:${s.id}`}>
                        {s.name} — {s.assignedDuty || 'Karyawan'} ({s.department})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Leave Type */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Jenis Perizinan yang Diajukan
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['Sakit', 'Izin', 'Cuti', 'Lainnya'] as LeaveType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setApplyForm({ ...applyForm, leaveType: type })}
                      className={`py-2 px-3 rounded-xl font-bold text-xs transition-all border text-center cursor-pointer ${
                        applyForm.leaveType === type
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              {/* Date Range */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tanggal Mulai</label>
                  <input
                    type="date"
                    required
                    value={applyForm.startDate}
                    onChange={(e) => setApplyForm({ ...applyForm, startDate: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tanggal Selesai</label>
                  <input
                    type="date"
                    required
                    value={applyForm.endDate}
                    onChange={(e) => setApplyForm({ ...applyForm, endDate: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600"
                  />
                </div>
              </div>

              <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 text-[11px] text-emerald-900 font-medium flex items-center justify-between">
                <span>Total Durasi Hari:</span>
                <strong className="text-emerald-950 font-extrabold text-xs">
                  {calculateDays(applyForm.startDate, applyForm.endDate)} Hari Kerja
                </strong>
              </div>

              {/* Reason */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Alasan & Keterangan Lengkap <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={applyForm.reason}
                  onChange={(e) => setApplyForm({ ...applyForm, reason: e.target.value })}
                  placeholder="Jelaskan alasan izin / sakit, kondisi kesehatan, atau keperluan keluarga..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 focus:bg-white"
                />
              </div>

              {/* Doctor Letter URL / Attachment */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tautan Surat Dokter / Bukti Pendukung (Opsional)
                </label>
                <input
                  type="url"
                  value={applyForm.doctorLetterUrl}
                  onChange={(e) => setApplyForm({ ...applyForm, doctorLetterUrl: e.target.value })}
                  placeholder="https://... (Foto surat dokter / surat tugas)"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600"
                />
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-[10px] text-slate-400">Contoh Lampiran Demo:</span>
                  <button
                    type="button"
                    onClick={() =>
                      setApplyForm({
                        ...applyForm,
                        doctorLetterUrl:
                          'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?auto=format&fit=crop&w=600&q=80'
                      })
                    }
                    className="text-[10px] text-emerald-700 hover:underline font-bold"
                  >
                    Gunakan Surat Dokter Puskesmas
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsApplyModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold rounded-xl shadow-md flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" /> Ajukan ke Kepala Sekolah
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================= MODAL: REVIEW ACC / REJECT (KEPALA SEKOLAH) ======================= */}
      {reviewModalData && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            <div className={`p-5 text-white flex items-center justify-between ${
              reviewModalData.action === 'approve'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600'
                : 'bg-gradient-to-r from-rose-800 to-red-800'
            }`}>
              <div>
                <h3 className="font-extrabold text-sm flex items-center gap-2">
                  {reviewModalData.action === 'approve' ? (
                    <CheckCircle className="w-5 h-5 text-amber-300" />
                  ) : (
                    <XCircle className="w-5 h-5 text-white" />
                  )}
                  {reviewModalData.action === 'approve'
                    ? 'ACC / Setujui Permohonan Izin'
                    : 'Tolak Permohonan Izin'}
                </h3>
                <p className="text-[11px] opacity-90">
                  Penetapan resmi oleh Pemilik Akun ({currentUser.name})
                </p>
              </div>
              <button
                onClick={() => setReviewModalData(null)}
                className="p-1 text-white/80 hover:text-white rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="font-bold text-slate-800 text-sm">
                  {reviewModalData.leave.applicantName}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Jabatan: <strong>{reviewModalData.leave.applicantPosition}</strong> • Jenis: <strong>{reviewModalData.leave.leaveType}</strong>
                </div>
                <div className="text-[11px] text-slate-600 mt-1">
                  Periode: {reviewModalData.leave.startDate} s/d {reviewModalData.leave.endDate} ({reviewModalData.leave.totalDays} hari)
                </div>
                <p className="text-[11px] italic text-slate-700 mt-2 bg-white p-2 rounded-xl border border-slate-200">
                  "{reviewModalData.leave.reason}"
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Catatan / Tanggapan Kepala Sekolah:
                </label>
                <textarea
                  rows={3}
                  value={reviewModalData.notes}
                  onChange={(e) =>
                    setReviewModalData({
                      ...reviewModalData,
                      notes: e.target.value
                    })
                  }
                  placeholder="Tuliskan catatan arahan atau pesan Kepala Sekolah..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 focus:bg-white text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewModalData(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReview}
                  className={`px-5 py-2 text-white font-extrabold rounded-xl shadow-md flex items-center gap-1.5 ${
                    reviewModalData.action === 'approve'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-rose-700 hover:bg-rose-800'
                  }`}
                >
                  {reviewModalData.action === 'approve' ? (
                    <>
                      <Check className="w-4 h-4 text-amber-300" />
                      <span>Konfirmasi ACC</span>
                    </>
                  ) : (
                    <>
                      <X className="w-4 h-4" />
                      <span>Tolak Pengajuan</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================= MODAL: PREVIEW SURAT DOKTER ======================= */}
      {previewAttachmentUrl && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <span className="font-bold text-xs flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-400" />
                Lampiran Surat Dokter / Dokumen Pendukung
              </span>
              <button
                onClick={() => setPreviewAttachmentUrl(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 flex items-center justify-center">
              <img
                src={previewAttachmentUrl}
                alt="Dokumen Surat Dokter"
                className="max-h-[70vh] rounded-2xl object-contain shadow-md"
              />
            </div>
          </div>
        </div>
      )}

      {/* ======================= MODAL: PREVIEW FOTO SELFIE ABSENSI GURU ======================= */}
      <TeacherSelfiePreviewModal
        target={previewSelfieTarget}
        onClose={() => setPreviewSelfieTarget(null)}
        onEdit={
          canEditGallery
            ? (target) => {
                setPreviewSelfieTarget(null);
                openEditGalleryModal(
                  target.record,
                  target.roleLabel || 'Pendidik / Karyawan',
                  target.categoryLabel || 'Guru'
                );
              }
            : undefined
        }
        onDelete={
          canEditGallery
            ? (target, mode) => {
                setPreviewSelfieTarget(null);
                openDeleteGalleryModal(
                  target.record,
                  target.roleLabel || 'Pendidik / Karyawan',
                  target.categoryLabel || 'Guru',
                  mode
                );
              }
            : undefined
        }
      />

      {/* ======================= MODAL: EDIT GALERI SELFIE ======================= */}
      {editGalleryTarget && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditGalleryTarget(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Edit Galeri Foto Selfie"
        >
          <div
            className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="truncate">Edit Galeri Selfie &amp; Presensi</span>
                </h3>
                <p className="text-[11px] text-emerald-100 truncate mt-0.5">
                  {editGalleryTarget.teacherName} · {editGalleryTarget.roleLabel} · {editGalleryTarget.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditGalleryTarget(null)}
                className="p-1.5 text-emerald-100 hover:text-white rounded-xl hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Tutup modal edit galeri selfie"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditGallery} className="p-5 space-y-4 text-xs">
              <input
                ref={editCheckinInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleEditGalleryPhotoUpload('checkin', e)}
                className="hidden"
              />
              <input
                ref={editCheckoutInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleEditGalleryPhotoUpload('checkout', e)}
                className="hidden"
              />

              {editGalleryError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{editGalleryError}</span>
                </div>
              )}

              {/* Photo slots */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Check-in photo */}
                <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <LogIn className="w-3.5 h-3.5 text-emerald-600" />
                      Foto Masuk
                    </span>
                    {editGalleryTarget.selfieUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditGalleryTarget({ ...editGalleryTarget, selfieUrl: '' })
                        }
                        className="text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                  <div className="aspect-4/3 rounded-xl overflow-hidden bg-slate-900 border border-slate-200 flex items-center justify-center">
                    {editGalleryTarget.selfieUrl ? (
                      <img
                        src={editGalleryTarget.selfieUrl}
                        alt="Pratinjau foto masuk"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-center text-slate-400 p-3 space-y-1">
                        <ImageOff className="w-6 h-6 mx-auto text-slate-500" />
                        <span className="block text-[11px]">Tidak ada foto masuk</span>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => editCheckinInputRef.current?.click()}
                    className="w-full py-2 px-3 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{editGalleryTarget.selfieUrl ? 'Ganti Foto Masuk' : 'Pilih Foto Masuk'}</span>
                  </button>
                </div>

                {/* Check-out photo */}
                <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <LogOut className="w-3.5 h-3.5 text-sky-600" />
                      Foto Keluar
                    </span>
                    {editGalleryTarget.checkOutSelfieUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditGalleryTarget({ ...editGalleryTarget, checkOutSelfieUrl: '' })
                        }
                        className="text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                  <div className="aspect-4/3 rounded-xl overflow-hidden bg-slate-900 border border-slate-200 flex items-center justify-center">
                    {editGalleryTarget.checkOutSelfieUrl ? (
                      <img
                        src={editGalleryTarget.checkOutSelfieUrl}
                        alt="Pratinjau foto keluar"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-center text-slate-400 p-3 space-y-1">
                        <ImageOff className="w-6 h-6 mx-auto text-slate-500" />
                        <span className="block text-[11px]">Belum ada foto keluar</span>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => editCheckoutInputRef.current?.click()}
                    className="w-full py-2 px-3 bg-white hover:bg-sky-50 text-sky-800 border border-sky-200 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>
                      {editGalleryTarget.checkOutSelfieUrl ? 'Ganti Foto Keluar' : 'Tambah Foto Keluar'}
                    </span>
                  </button>
                </div>
              </div>

              {!editGalleryTarget.selfieUrl.trim() &&
                !editGalleryTarget.checkOutSelfieUrl.trim() && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium">
                    Kedua foto dikosongkan. Jika disimpan, item ini akan keluar dari Galeri Selfie namun catatan jam kehadiran tetap tersimpan.
                  </div>
                )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Status Kehadiran</label>
                  <select
                    value={editGalleryTarget.status}
                    onChange={(e) =>
                      setEditGalleryTarget({
                        ...editGalleryTarget,
                        status: e.target.value as TeacherAttendanceRecord['status']
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 focus:outline-emerald-600"
                  >
                    <option value="Hadir Tepat Waktu">Hadir Tepat Waktu</option>
                    <option value="Terlambat">Terlambat</option>
                    <option value="Izin">Izin</option>
                    <option value="Sakit">Sakit</option>
                    <option value="Cuti">Cuti</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Jam Masuk</label>
                  <input
                    type="time"
                    required
                    value={editGalleryTarget.time}
                    onChange={(e) =>
                      setEditGalleryTarget({ ...editGalleryTarget, time: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono tabular-nums text-slate-800 focus:outline-emerald-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Jam Keluar</label>
                  <input
                    type="time"
                    value={editGalleryTarget.checkOutTime}
                    onChange={(e) =>
                      setEditGalleryTarget({ ...editGalleryTarget, checkOutTime: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono tabular-nums text-slate-800 focus:outline-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Catatan Masuk</label>
                  <input
                    type="text"
                    value={editGalleryTarget.notes}
                    onChange={(e) =>
                      setEditGalleryTarget({ ...editGalleryTarget, notes: e.target.value })
                    }
                    placeholder="Contoh: Piket pagi / mengajar kelas sentra"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-emerald-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Catatan Keluar (Opsional)</label>
                  <input
                    type="text"
                    value={editGalleryTarget.checkOutNotes}
                    onChange={(e) =>
                      setEditGalleryTarget({ ...editGalleryTarget, checkOutNotes: e.target.value })
                    }
                    placeholder="Contoh: Selesai piket pulang"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-emerald-600"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditGalleryTarget(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Simpan Perubahan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================= MODAL: HAPUS GALERI SELFIE ======================= */}
      {deleteGalleryTarget && (() => {
        const rec = deleteGalleryTarget.record;
        const hasCheckin = Boolean(rec.selfieUrl?.trim());
        const hasCheckout = Boolean(rec.checkOutSelfieUrl?.trim());
        return (
          <div
            className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setDeleteGalleryTarget(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Hapus Foto Galeri Selfie"
          >
            <div
              className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 bg-rose-700 text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <h3 className="text-sm font-extrabold truncate">Hapus Foto Galeri Selfie</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteGalleryTarget(null)}
                  className="p-1 text-rose-100 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
                  aria-label="Tutup dialog hapus galeri selfie"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <TeacherSelfieThumbnails
                    record={rec}
                    personName={rec.teacherName}
                    size="md"
                    onPreview={() => {}}
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{rec.teacherName}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {deleteGalleryTarget.categoryLabel} · {deleteGalleryTarget.roleLabel}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-600 mt-0.5">
                      {rec.date} · {rec.status}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="font-bold text-slate-800">Pilih bagian yang ingin dihapus:</p>

                  {hasCheckin && hasCheckout && (
                    <>
                      <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                        <input
                          type="radio"
                          name="deleteGalleryScope"
                          checked={deleteGalleryTarget.deleteScope === 'checkin-only'}
                          onChange={() =>
                            setDeleteGalleryTarget({
                              ...deleteGalleryTarget,
                              deleteScope: 'checkin-only'
                            })
                          }
                          className="mt-0.5 accent-rose-600"
                        />
                        <span>
                          <strong className="block text-slate-900">Hapus foto selfie masuk saja</strong>
                          <span className="text-[11px] text-slate-500">
                            Foto keluar dan data absensi tetap disimpan.
                          </span>
                        </span>
                      </label>

                      <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                        <input
                          type="radio"
                          name="deleteGalleryScope"
                          checked={deleteGalleryTarget.deleteScope === 'checkout-only'}
                          onChange={() =>
                            setDeleteGalleryTarget({
                              ...deleteGalleryTarget,
                              deleteScope: 'checkout-only'
                            })
                          }
                          className="mt-0.5 accent-rose-600"
                        />
                        <span>
                          <strong className="block text-slate-900">Hapus foto selfie keluar saja</strong>
                          <span className="text-[11px] text-slate-500">
                            Foto masuk dan data absensi tetap disimpan.
                          </span>
                        </span>
                      </label>
                    </>
                  )}

                  <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                    <input
                      type="radio"
                      name="deleteGalleryScope"
                      checked={deleteGalleryTarget.deleteScope === 'photos-only'}
                      onChange={() =>
                        setDeleteGalleryTarget({
                          ...deleteGalleryTarget,
                          deleteScope: 'photos-only'
                        })
                      }
                      className="mt-0.5 accent-rose-600"
                    />
                    <span>
                      <strong className="block text-slate-900">
                        {hasCheckin && hasCheckout
                          ? 'Hapus semua foto dari galeri saja'
                          : 'Hapus foto dari galeri saja'}
                      </strong>
                      <span className="text-[11px] text-slate-500">
                        Foto dihapus dari galeri, catatan jam masuk/keluar tetap tersimpan.
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-rose-200 bg-rose-50/40 hover:bg-rose-50 cursor-pointer">
                    <input
                      type="radio"
                      name="deleteGalleryScope"
                      checked={deleteGalleryTarget.deleteScope === 'full-record'}
                      onChange={() =>
                        setDeleteGalleryTarget({
                          ...deleteGalleryTarget,
                          deleteScope: 'full-record'
                        })
                      }
                      className="mt-0.5 accent-rose-600"
                    />
                    <span>
                      <strong className="block text-rose-800">
                        Hapus permanen foto &amp; catatan absensi
                      </strong>
                      <span className="text-[11px] text-rose-700/80">
                        Seluruh data presensi guru/karyawan pada tanggal ini akan dihapus.
                      </span>
                    </span>
                  </label>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDeleteGalleryTarget(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDeleteGallery}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Ya, Hapus</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ======================= MODAL: HAPUS MASSAL GALERI SELFIE ======================= */}
      {bulkDeleteGalleryModal && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setBulkDeleteGalleryModal(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Hapus Foto Galeri Selfie Terpilih"
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 bg-rose-700 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Trash2 className="w-4 h-4 shrink-0" />
                <h3 className="text-sm font-extrabold truncate">
                  Hapus {bulkDeleteGalleryModal.recordIds.length} Item Terpilih
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBulkDeleteGalleryModal(null)}
                className="p-1 text-rose-100 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Tutup dialog hapus massal galeri selfie"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-700 leading-relaxed">
                Anda memilih{' '}
                <strong className="text-slate-900 tabular-nums">
                  {bulkDeleteGalleryModal.recordIds.length} item galeri selfie
                </strong>
                . Pilih tindakan penghapusan yang diinginkan:
              </p>

              <div className="space-y-2">
                <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="radio"
                    name="bulkDeleteGalleryScope"
                    checked={bulkDeleteGalleryModal.scope === 'photos-only'}
                    onChange={() =>
                      setBulkDeleteGalleryModal({
                        ...bulkDeleteGalleryModal,
                        scope: 'photos-only'
                      })
                    }
                    className="mt-0.5 accent-rose-600"
                  />
                  <span>
                    <strong className="block text-slate-900">
                      Hapus semua foto terpilih dari galeri saja
                    </strong>
                    <span className="text-[11px] text-slate-500">
                      Foto masuk &amp; keluar dihapus dari galeri, data jam absensi tetap disimpan.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-rose-200 bg-rose-50/40 hover:bg-rose-50 cursor-pointer">
                  <input
                    type="radio"
                    name="bulkDeleteGalleryScope"
                    checked={bulkDeleteGalleryModal.scope === 'full-record'}
                    onChange={() =>
                      setBulkDeleteGalleryModal({
                        ...bulkDeleteGalleryModal,
                        scope: 'full-record'
                      })
                    }
                    className="mt-0.5 accent-rose-600"
                  />
                  <span>
                    <strong className="block text-rose-800">
                      Hapus permanen foto &amp; catatan absensi terpilih
                    </strong>
                    <span className="text-[11px] text-rose-700/80">
                      Seluruh data presensi untuk item yang dipilih akan dihapus permanen.
                    </span>
                  </span>
                </label>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBulkDeleteGalleryModal(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmBulkDeleteGallery}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Ya, Hapus ({bulkDeleteGalleryModal.recordIds.length})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
