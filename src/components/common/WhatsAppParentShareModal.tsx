import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Announcement, HalaqohAssessment, Student } from '../../types';
import { exportHalaqohReportPDF, preloadSchoolLogoForPdf } from '../../services/pdfService';
import { resolveMutabaahSigners } from '../../utils/reportSignatures';
import {
  buildWhatsAppDirectUrl,
  canNativeSharePdfFile,
  composeAnnouncementWhatsAppMessage,
  composeMutabaahWhatsAppMessage,
  hasValidWhatsAppPhone,
  normalizeShareSettings,
  normalizeWhatsAppPhone,
  sharePdfFileViaWebShare
} from '../../utils/whatsappShare';
import {
  MessageCircle,
  X,
  Settings2,
  Search,
  Check,
  Copy,
  Download,
  Share2,
  Users,
  UserCheck,
  Phone,
  FileText,
  ExternalLink
} from 'lucide-react';

interface WhatsAppParentShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  mode: 'announcement' | 'mutabaah';
  announcement?: Announcement | null;
  initialStudent?: Student | null;
  focusedAssessment?: HalaqohAssessment | null;
}

const isIqroRecord = (item: HalaqohAssessment): boolean =>
  item.category === 'Iqro' ||
  item.type === 'Membaca Iqro' ||
  item.type === 'Tilawati/Iqro';

export const WhatsAppParentShareModal: React.FC<WhatsAppParentShareModalProps> = ({
  isOpen,
  onClose,
  onOpenSettings,
  mode,
  announcement,
  initialStudent,
  focusedAssessment
}) => {
  const {
    students,
    teachers,
    halaqohGroups,
    users,
    schoolProfile,
    halaqohAssessments,
    updateStudent,
    canEditSchoolData
  } = useApp();

  const shareSettings = useMemo(
    () => normalizeShareSettings(schoolProfile.shareSettings),
    [schoolProfile.shareSettings]
  );

  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [messageDraft, setMessageDraft] = useState<string>('');
  const [copiedMsg, setCopiedMsg] = useState<boolean>(false);
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});
  const [statusFeedback, setStatusFeedback] = useState<{
    type: 'success' | 'info';
    text: string;
  } | null>(null);

  const classList = useMemo(
    () => Array.from(new Set(students.map((s) => s.className))).sort(),
    [students]
  );

  useEffect(() => {
    if (!isOpen) return;
    void preloadSchoolLogoForPdf(schoolProfile.logoUrl);
    const defaultStudent = initialStudent || students[0] || null;
    setSelectedStudentId(defaultStudent?.id || '');
    setPhoneInput(defaultStudent?.parentPhone || '');
    setClassFilter('all');
    setSearchQuery('');
    setCopiedMsg(false);
    setStatusFeedback(null);
  }, [isOpen, initialStudent, students, mode, announcement?.id, schoolProfile.logoUrl]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || students[0] || null,
    [students, selectedStudentId]
  );

  useEffect(() => {
    if (selectedStudent) {
      setPhoneInput(selectedStudent.parentPhone || '');
    }
  }, [selectedStudent?.id, selectedStudent?.parentPhone]);

  const mutabaahSigners = useMemo(() => {
    if (!selectedStudent) return null;
    return resolveMutabaahSigners({
      student: selectedStudent,
      className: selectedStudent.className,
      halaqohName: selectedStudent.halaqohGroup,
      schoolProfile,
      teachers,
      halaqohGroups,
      users,
      fallbackTeacherName: focusedAssessment?.teacherName
    });
  }, [
    selectedStudent,
    schoolProfile,
    teachers,
    halaqohGroups,
    users,
    focusedAssessment?.teacherName
  ]);

  const expectedPdfFileName = useMemo(() => {
    if (!selectedStudent) return '';
    const stdRecords = halaqohAssessments.filter((h) => h.studentId === selectedStudent.id);
    const activeTahfidz =
      focusedAssessment && !isIqroRecord(focusedAssessment)
        ? focusedAssessment
        : stdRecords.find((h) => !isIqroRecord(h));
    const activeIqro =
      focusedAssessment && isIqroRecord(focusedAssessment)
        ? focusedAssessment
        : stdRecords.find((h) => isIqroRecord(h));
    const reportDate =
      activeTahfidz?.date || activeIqro?.date || new Date().toISOString().split('T')[0];
    return `Laporan_Halaqoh_2_Lembar_${selectedStudent.name.replace(/\s+/g, '_')}_${reportDate}.pdf`;
  }, [selectedStudent, halaqohAssessments, focusedAssessment]);

  // Auto-generate message draft when student, announcement, or settings change
  useEffect(() => {
    if (!isOpen) return;

    if (mode === 'announcement' && announcement) {
      setMessageDraft(
        composeAnnouncementWhatsAppMessage({
          announcement,
          schoolProfile,
          settings: shareSettings,
          student: selectedStudent || undefined
        })
      );
      return;
    }

    if (mode === 'mutabaah' && selectedStudent && mutabaahSigners) {
      setMessageDraft(
        composeMutabaahWhatsAppMessage({
          student: selectedStudent,
          assessments: halaqohAssessments,
          schoolProfile,
          settings: shareSettings,
          signers: mutabaahSigners,
          focusedAssessment: focusedAssessment || undefined,
          pdfFileName: expectedPdfFileName
        })
      );
    }
  }, [
    isOpen,
    mode,
    announcement,
    selectedStudent,
    schoolProfile,
    shareSettings,
    halaqohAssessments,
    mutabaahSigners,
    focusedAssessment,
    expectedPdfFileName
  ]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'all' && s.className !== classFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        (s.parentPhone || '').toLowerCase().includes(q)
      );
    });
  }, [students, classFilter, searchQuery]);

  if (!isOpen) return null;

  const generateMutabaahPdf = (download: boolean) => {
    if (!selectedStudent) return null;
    const studentHistory = halaqohAssessments.filter((h) => h.studentId === selectedStudent.id);
    const studentTahfidz =
      focusedAssessment && !isIqroRecord(focusedAssessment)
        ? focusedAssessment
        : studentHistory.find((h) => !isIqroRecord(h));
    const studentIqro =
      focusedAssessment && isIqroRecord(focusedAssessment)
        ? focusedAssessment
        : studentHistory.find((h) => isIqroRecord(h));

    return exportHalaqohReportPDF(
      selectedStudent,
      studentTahfidz,
      studentIqro,
      studentHistory,
      {
        schoolProfile,
        halaqohGroups,
        teachers,
        users
      },
      { download }
    );
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(messageDraft);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2000);
    }
  };

  const handleSaveEditedPhone = () => {
    if (!selectedStudent || !canEditSchoolData) return;
    const clean = phoneInput.trim();
    if (!clean) return;
    updateStudent({
      ...selectedStudent,
      parentPhone: clean
    });
    setStatusFeedback({
      type: 'success',
      text: `Nomor WhatsApp ${selectedStudent.parentName} diperbarui menjadi ${clean}.`
    });
  };

  const handleNativeSharePdf = async () => {
    if (!selectedStudent) return;
    const generated = generateMutabaahPdf(false);
    if (!generated) return;

    const result = await sharePdfFileViaWebShare({
      blob: generated.blob,
      fileName: generated.fileName,
      title: `Laporan Mutabaah ${selectedStudent.name}`,
      text: messageDraft
    });

    if (result.shared) {
      setSentIds((prev) => ({ ...prev, [selectedStudent.id]: true }));
      setStatusFeedback({
        type: 'success',
        text: `File PDF ${generated.fileName} berhasil dibagikan!`
      });
    } else {
      // Fallback: download PDF and copy text so teacher can attach directly in WhatsApp
      generateMutabaahPdf(true);
      try {
        await navigator.clipboard.writeText(messageDraft);
      } catch {
        // ignore clipboard denial
      }
      setStatusFeedback({
        type: 'info',
        text:
          result.reason ||
          `File PDF ${generated.fileName} telah diunduh & teks pesan disalin. Silakan lampirkan file PDF pada chat WhatsApp orang tua.`
      });
    }
  };

  const normalizedTargetPhone = normalizeWhatsAppPhone(phoneInput, shareSettings.countryCode);
  const directWhatsAppUrl = buildWhatsAppDirectUrl(
    phoneInput,
    messageDraft,
    shareSettings.countryCode
  );
  const generalWhatsAppUrl = buildWhatsAppDirectUrl(
    undefined,
    mode === 'announcement' && announcement
      ? composeAnnouncementWhatsAppMessage({
          announcement,
          schoolProfile,
          settings: shareSettings
        })
      : messageDraft,
    shareSettings.countryCode
  );
  const phoneModified =
    Boolean(selectedStudent) &&
    phoneInput.trim() !== (selectedStudent?.parentPhone || '').trim();
  const nativeShareSupported = canNativeSharePdfFile();

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-emerald-200 overflow-hidden my-6 animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/15 rounded-2xl text-amber-300">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">
                {mode === 'mutabaah'
                  ? 'Share PDF Laporan Mutabaah ke WhatsApp Orang Tua'
                  : 'Share Papan Pengumuman ke WhatsApp Orang Tua'}
              </h3>
              <p className="text-[11px] text-emerald-100">
                {mode === 'mutabaah'
                  ? 'Kirim langsung ke nomor WA wali murid terdaftar beserta unduhan PDF 2 Lembar (Tahfidz & Iqro).'
                  : 'Pilih orang tua siswa untuk mengirim langsung ke nomor WhatsApp terdaftar atau kirim ke grup WA.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white border border-white/25 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Settings2 className="w-3.5 h-3.5 text-amber-300" /> Pengaturan Share
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-emerald-100 hover:text-white rounded-xl hover:bg-white/10 cursor-pointer"
              aria-label="Tutup modal share WhatsApp"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5 text-xs max-h-[78vh] overflow-y-auto">
          {statusFeedback && (
            <div
              className={`p-3 rounded-2xl border font-semibold flex items-center gap-2 ${
                statusFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{statusFeedback.text}</span>
            </div>
          )}

          {/* MODE MUTABAAH: Select Student + Direct Parent WA + PDF Controls */}
          {mode === 'mutabaah' && selectedStudent && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 space-y-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Pilih Santri / Siswa
                  </label>
                  <select
                    value={selectedStudent.id}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-emerald-200 rounded-xl font-bold text-slate-900 focus:outline-emerald-600"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.className}) — {s.parentName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <img
                    src={selectedStudent.photoUrl}
                    alt={selectedStudent.name}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-xl object-cover border border-emerald-300 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-extrabold text-slate-900 truncate">
                      {selectedStudent.parentName}
                    </div>
                    <div className="text-[11px] text-slate-600 truncate">
                      Wali dari {selectedStudent.name} · {selectedStudent.className}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nomor WhatsApp Orang Tua
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Phone className="w-3.5 h-3.5 text-emerald-700 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="0812-xxxx-xxxx"
                        className="w-full pl-8 pr-3 py-2 bg-white border border-emerald-200 rounded-xl font-mono font-bold text-slate-900 focus:outline-emerald-600"
                      />
                    </div>
                    {canEditSchoolData && phoneModified && (
                      <button
                        type="button"
                        onClick={handleSaveEditedPhone}
                        className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Simpan No.
                      </button>
                    )}
                  </div>
                  <div className="text-[11px] mt-1 font-medium">
                    {normalizedTargetPhone ? (
                      <span className="text-emerald-800">
                        Siap kirim ke WA: <strong className="font-mono">+{normalizedTargetPhone}</strong>
                      </span>
                    ) : (
                      <span className="text-rose-700">
                        Nomor WA belum valid — isi nomor HP orang tua atau gunakan WhatsApp Umum.
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-emerald-700" />
                    Berkas PDF Laporan Mutabaah (2 Lembar)
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200 font-mono text-[11px] text-slate-700 break-all">
                    {expectedPdfFileName}
                  </div>
                  {mutabaahSigners && (
                    <div className="text-[11px] text-slate-600 leading-relaxed">
                      Tertanda: <strong>{mutabaahSigners.principalName}</strong> (Kepala Sekolah) ·{' '}
                      <strong>{mutabaahSigners.classTeacherName}</strong> (Guru Kelas) ·{' '}
                      <strong>{mutabaahSigners.halaqohMentorName}</strong> (Pengampu Halaqoh)
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const res = generateMutabaahPdf(true);
                      if (res) {
                        setStatusFeedback({
                          type: 'success',
                          text: `PDF ${res.fileName} berhasil diunduh.`
                        });
                      }
                    }}
                    className="px-3.5 py-2 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" /> Unduh PDF Saja
                  </button>

                  <button
                    type="button"
                    onClick={handleNativeSharePdf}
                    className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    title="Kirim langsung file PDF melalui menu Share Android/perangkat"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    {nativeShareSupported ? 'Kirim File PDF Langsung' : 'Siapkan File PDF & Teks'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODE ANNOUNCEMENT: Parent List + Search + Direct One-Click WA */}
          {mode === 'announcement' && announcement && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/50">
                <div className="text-[11px] font-bold text-emerald-800">
                  Pengumuman yang dibagikan · {announcement.category} · {announcement.date}
                </div>
                <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                  {announcement.title}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 justify-between">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama siswa, nama orang tua, atau nomor WA..."
                    className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 focus:bg-white"
                  />
                </div>
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-700 focus:outline-emerald-600"
                >
                  <option value="all">Semua Kelas ({students.length})</option>
                  {classList.map((c) => (
                    <option key={c} value={c}>
                      Kelas {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] font-bold text-slate-600">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-700" />
                    Daftar Nomor WhatsApp Orang Tua ({filteredStudents.length})
                  </span>
                  <span>Klik &ldquo;Kirim WA&rdquo; untuk langsung chat orang tua</span>
                </div>

                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                  {filteredStudents.length === 0 ? (
                    <div className="p-6 text-center text-slate-400">
                      Tidak ada data orang tua yang cocok dengan pencarian.
                    </div>
                  ) : (
                    filteredStudents.map((std) => {
                      const isSelected = selectedStudent?.id === std.id;
                      const isValidWa = hasValidWhatsAppPhone(
                        std.parentPhone,
                        shareSettings.countryCode
                      );
                      const rowMessage = composeAnnouncementWhatsAppMessage({
                        announcement,
                        schoolProfile,
                        settings: shareSettings,
                        student: std
                      });
                      const rowWaUrl = buildWhatsAppDirectUrl(
                        std.parentPhone,
                        rowMessage,
                        shareSettings.countryCode
                      );
                      const isSent = Boolean(sentIds[std.id]);

                      return (
                        <div
                          key={std.id}
                          onClick={() => setSelectedStudentId(std.id)}
                          className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${
                            isSelected ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 flex items-center gap-2">
                              <span className="truncate">{std.parentName}</span>
                              <span className="text-[11px] font-medium text-slate-500">
                                · Wali {std.name} ({std.className})
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-600">
                              WA: {std.parentPhone || 'Belum diisi'}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isSent && (
                              <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                                <UserCheck className="w-3.5 h-3.5" /> Dibuka
                              </span>
                            )}
                            <a
                              href={rowWaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedStudentId(std.id);
                                setSentIds((prev) => ({ ...prev, [std.id]: true }));
                              }}
                              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                                isValidWa
                                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                  : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                              }`}
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              {isValidWa ? 'Kirim WA' : 'Pilih Kontak'}
                            </a>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Selected Student Quick Number Override */}
              {selectedStudent && (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-700">
                    Pratinjau pesan untuk: <strong>{selectedStudent.parentName}</strong> (
                    {selectedStudent.name})
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="0812-xxxx-xxxx"
                      className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl font-mono text-xs font-bold w-44 focus:outline-emerald-600"
                    />
                    {canEditSchoolData && phoneModified && (
                      <button
                        type="button"
                        onClick={handleSaveEditedPhone}
                        className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Simpan No.
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Message Editor Preview */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="font-bold text-slate-800">
                Isi Pesan WhatsApp (Dapat Diedit Sebelum Dikirim)
              </label>
              <button
                type="button"
                onClick={handleCopyMessage}
                className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg flex items-center gap-1 cursor-pointer"
              >
                {copiedMsg ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" /> Disalin
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Salin Pesan
                  </>
                )}
              </button>
            </div>
            <textarea
              rows={7}
              value={messageDraft}
              onChange={(e) => setMessageDraft(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl focus:outline-emerald-600 focus:bg-white font-sans text-xs leading-relaxed"
            />
          </div>

          {/* Modal Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <a
              href={generalWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Buka WhatsApp (Pilih Grup / Kontak Bebas)
            </a>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                Tutup
              </button>

              <a
                href={directWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  if (mode === 'mutabaah' && shareSettings.autoDownloadPdfOnShare) {
                    const res = generateMutabaahPdf(true);
                    if (res) {
                      setStatusFeedback({
                        type: 'success',
                        text: `PDF ${res.fileName} diunduh otomatis. Silakan lampirkan pada chat WhatsApp ${selectedStudent?.parentName || 'orang tua'}.`
                      });
                    }
                  }
                  if (selectedStudent) {
                    setSentIds((prev) => ({ ...prev, [selectedStudent.id]: true }));
                  }
                }}
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl shadow-md flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4 text-amber-300" />
                {mode === 'mutabaah' && shareSettings.autoDownloadPdfOnShare
                  ? 'Unduh PDF & Kirim ke WA Orang Tua'
                  : 'Kirim ke WhatsApp Orang Tua'}
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
