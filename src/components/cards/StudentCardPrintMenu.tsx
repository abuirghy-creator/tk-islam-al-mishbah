import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Student } from '../../types';
import { StudentQrCard } from './StudentQrCard';
import { StudentCardModal } from './StudentCardModal';
import { exportStudentIdCardPDF } from '../../services/pdfService';
import { SCHOOL_ASSETS } from '../../assets/images';
import {
  CreditCard,
  Download,
  Eye,
  Filter,
  Loader2,
  MapPin,
  Search,
  CheckCircle2
} from 'lucide-react';

export const StudentCardPrintMenu: React.FC = () => {
  const { students, halaqohGroups, schoolProfile } = useApp();

  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [displayMode, setDisplayMode] = useState<'qr_and_barcode' | 'qr_only' | 'barcode_only'>('qr_and_barcode');
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [selectedHalaqoh, setSelectedHalaqoh] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [previewStudent, setPreviewStudent] = useState<Student | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string>('');

  const classList = ['TK A-1', 'TK A-2', 'TK B-1', 'TK B-2', 'Playgroup'];

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((std) => {
      const matchClass = !selectedClass || std.className === selectedClass;
      const matchHalaqoh = !selectedHalaqoh || std.halaqohGroup === selectedHalaqoh;
      const matchSearch =
        !q ||
        std.name.toLowerCase().includes(q) ||
        std.id.toLowerCase().includes(q) ||
        std.nisn.toLowerCase().includes(q) ||
        (std.address || '').toLowerCase().includes(q);
      return matchClass && matchHalaqoh && matchSearch;
    });
  }, [students, selectedClass, selectedHalaqoh, searchQuery]);

  const handleDownloadSinglePDF = async (
    student: Student,
    targetOrientation: 'portrait' | 'landscape' = orientation
  ) => {
    const key = `${student.id}:${targetOrientation}`;
    setDownloadingKey(key);
    setStatusFeedback('');
    try {
      await exportStudentIdCardPDF(student, {
        orientation: targetOrientation,
        schoolProfile,
        displayMode
      });
      setStatusFeedback(
        `Kartu PDF (${targetOrientation === 'landscape' ? 'Landscape' : 'Portrait'}) untuk ${student.name} (${student.id}) berhasil diunduh.`
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadAllIndividually = async () => {
    if (filteredStudents.length === 0) return;
    setBatchProgress({ current: 0, total: filteredStudents.length });
    setStatusFeedback('');
    try {
      for (let i = 0; i < filteredStudents.length; i++) {
        const std = filteredStudents[i];
        setBatchProgress({ current: i + 1, total: filteredStudents.length });
        await exportStudentIdCardPDF(std, {
          orientation,
          schoolProfile,
          displayMode
        });
        if (i < filteredStudents.length - 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 350));
        }
      }
      setStatusFeedback(
        `Selesai! ${filteredStudents.length} file PDF kartu siswa (${orientation === 'landscape' ? 'Landscape' : 'Portrait'}) telah diunduh satu persatu.`
      );
    } finally {
      setBatchProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Green Hero Banner */}
      <div className="bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 rounded-3xl p-6 text-white shadow-lg flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border border-emerald-400/50">
        <div className="flex items-start gap-4">
          <img
            src={schoolProfile.logoUrl || SCHOOL_ASSETS.logo}
            alt="Logo Al Mishbah"
            className="w-14 h-14 rounded-2xl object-cover bg-white border-2 border-emerald-200 shadow-md shrink-0"
          />
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="p-1 bg-white/15 rounded-lg text-amber-200">
                <CreditCard className="w-4 h-4" />
              </span>
              <span className="text-[11px] uppercase font-bold tracking-wider text-emerald-50">
                Desain Hijau Resmi &bull; Logo {schoolProfile.name || 'TK Islam Al Mishbah'}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold">
              Cetak Kartu Siswa (Download PDF Satu Persatu)
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100 max-w-2xl mt-1">
              Download kartu siswa menjadi <strong>file PDF satu persatu per anak</strong> dengan pilihan model{' '}
              <strong>Portrait</strong> atau <strong>Landscape</strong>. Memuat <strong>Foto, Nama, Nomor Induk, &amp; Alamat</strong> tanpa nama orang tua.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={filteredStudents.length === 0 || batchProgress !== null}
          onClick={handleDownloadAllIndividually}
          className="px-4 py-3 bg-amber-400 hover:bg-amber-300 disabled:bg-slate-400 text-emerald-950 font-extrabold text-xs rounded-2xl shadow-lg transition-all flex items-center gap-2 cursor-pointer shrink-0"
        >
          {batchProgress ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Mengunduh {batchProgress.current}/{batchProgress.total} PDF...
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              Unduh Semua Satu Persatu ({filteredStudents.length} PDF)
            </>
          )}
        </button>
      </div>

      {statusFeedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-2xl text-xs font-bold flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{statusFeedback}</span>
        </div>
      )}

      {/* Main Filter & Orientation Control Panel */}
      <div className="bg-white rounded-3xl p-5 shadow-xs border border-slate-200 space-y-5">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-slate-100 pb-4">
          {/* Orientation Model Picker: Portrait vs Landscape */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-extrabold text-slate-700">Model Pratinjau &amp; Massal:</span>
            <div className="flex items-center gap-1.5 bg-emerald-50 p-1.5 rounded-2xl border border-emerald-200">
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  orientation === 'portrait'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-emerald-900 hover:bg-emerald-100'
                }`}
              >
                Model Portrait
              </button>
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  orientation === 'landscape'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-emerald-900 hover:bg-emerald-100'
                }`}
              >
                Model Landscape
              </button>
            </div>

            <select
              value={displayMode}
              onChange={(e) => setDisplayMode(e.target.value as 'qr_and_barcode' | 'qr_only' | 'barcode_only')}
              className="text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-emerald-600"
            >
              <option value="qr_and_barcode">QR Code + Barcode</option>
              <option value="qr_only">Hanya QR Code</option>
              <option value="barcode_only">Hanya Barcode</option>
            </select>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama / no. induk / alamat..."
                className="bg-transparent font-medium text-slate-700 focus:outline-none w-full sm:w-44"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="bg-transparent font-bold text-slate-700 focus:outline-none"
              >
                <option value="">Semua Kelas</option>
                {classList.map((c) => (
                  <option key={c} value={c}>
                    Kelas {c}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={selectedHalaqoh}
              onChange={(e) => setSelectedHalaqoh(e.target.value)}
              className="text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-emerald-600 max-w-[180px]"
            >
              <option value="">Semua Halaqoh</option>
              {halaqohGroups.map((g) => (
                <option key={g.id} value={g.name}>
                  {g.shortName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Cards Grid Per Student */}
        {filteredStudents.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-slate-300 rounded-2xl text-xs text-slate-500">
            Tidak ada data siswa yang sesuai dengan filter pencarian.
          </div>
        ) : (
          <div
            className={`grid gap-6 ${
              orientation === 'landscape'
                ? 'grid-cols-1 xl:grid-cols-2'
                : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
            }`}
          >
            {filteredStudents.map((std) => {
              const isPortraitBusy = downloadingKey === `${std.id}:portrait`;
              const isLandscapeBusy = downloadingKey === `${std.id}:landscape`;
              return (
                <div
                  key={std.id}
                  className="p-4 rounded-3xl border border-emerald-200 bg-gradient-to-b from-emerald-50/40 to-white flex flex-col items-center justify-between gap-4 shadow-2xs hover:shadow-md hover:border-emerald-400 transition-all"
                >
                  {/* Live Visual Preview of Card */}
                  <div className="flex justify-center w-full overflow-x-auto py-1">
                    <StudentQrCard
                      student={std}
                      orientation={orientation}
                      displayMode={displayMode}
                    />
                  </div>

                  {/* Student Summary + One-by-One PDF Buttons */}
                  <div className="w-full pt-3 border-t border-emerald-100 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 text-left">
                        <div className="text-xs font-extrabold text-slate-800 truncate">
                          {std.name}
                        </div>
                        <div className="text-[10px] font-mono text-emerald-800 font-bold">
                          {std.className} &bull; Nomor Induk: {std.nisn}
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span className="truncate">{std.address || '-'}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewStudent(std)}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] rounded-xl transition-all flex items-center gap-1 cursor-pointer shrink-0"
                        title="Lihat Pratinjau Modal"
                      >
                        <Eye className="w-3 h-3" />
                        Pratinjau
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isPortraitBusy}
                        onClick={() => handleDownloadSinglePDF(std, 'portrait')}
                        className={`px-3 py-2 font-bold text-[11px] rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                          orientation === 'portrait'
                            ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300'
                        }`}
                      >
                        {isPortraitBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        PDF Portrait
                      </button>
                      <button
                        type="button"
                        disabled={isLandscapeBusy}
                        onClick={() => handleDownloadSinglePDF(std, 'landscape')}
                        className={`px-3 py-2 font-bold text-[11px] rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                          orientation === 'landscape'
                            ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300'
                        }`}
                      >
                        {isLandscapeBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        PDF Landscape
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Preview for individual customization */}
      {previewStudent && (
        <StudentCardModal
          student={previewStudent}
          initialOrientation={orientation}
          onClose={() => setPreviewStudent(null)}
        />
      )}
    </div>
  );
};
