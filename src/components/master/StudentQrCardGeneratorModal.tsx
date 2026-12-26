import React, { useState } from 'react';
import { Student } from '../../types';
import { StudentQrCard } from '../cards/StudentQrCard';
import { useApp } from '../../context/AppContext';
import { exportStudentIdCardPDF } from '../../services/pdfService';
import {
  QrCode,
  Printer,
  X,
  CheckSquare,
  Square,
  Filter,
  Download,
  Info,
  Loader2
} from 'lucide-react';

interface StudentQrCardGeneratorModalProps {
  students: Student[];
  onClose: () => void;
  initialSelectedStudentId?: string;
}

export const StudentQrCardGeneratorModal: React.FC<StudentQrCardGeneratorModalProps> = ({
  students,
  onClose,
  initialSelectedStudentId
}) => {
  const { schoolProfile } = useApp();
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(() => {
    if (initialSelectedStudentId) {
      return [initialSelectedStudentId];
    }
    return students.map((s) => s.id);
  });

  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [displayMode, setDisplayMode] = useState<'qr_and_barcode' | 'qr_only' | 'barcode_only'>('qr_and_barcode');
  const [isExportingBatch, setIsExportingBatch] = useState(false);

  const classList = ['TK A-1', 'TK A-2', 'TK B-1', 'TK B-2', 'Playgroup'];

  const filteredStudents = students.filter(
    (s) => !selectedClass || s.className === selectedClass
  );

  const selectedStudents = students.filter((s) => selectedStudentIds.includes(s.id));

  const handleToggleStudent = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    const idsInCurrentView = filteredStudents.map((s) => s.id);
    const allSelected = idsInCurrentView.every((id) => selectedStudentIds.includes(id));
    if (allSelected) {
      setSelectedStudentIds((prev) => prev.filter((id) => !idsInCurrentView.includes(id)));
    } else {
      setSelectedStudentIds((prev) => Array.from(new Set([...prev, ...idsInCurrentView])));
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadSelectedPDFs = async () => {
    if (selectedStudents.length === 0) return;
    setIsExportingBatch(true);
    try {
      for (let i = 0; i < selectedStudents.length; i++) {
        await exportStudentIdCardPDF(selectedStudents[i], {
          orientation,
          schoolProfile,
          displayMode
        });
        if (i < selectedStudents.length - 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 350));
        }
      }
    } finally {
      setIsExportingBatch(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-3xl max-w-5xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[95vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/15 text-emerald-100 rounded-2xl shadow-sm">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-base sm:text-lg">
                  Generator &amp; Cetak Kartu Siswa (PDF Per Anak)
                </h3>
                <span className="text-[10px] font-bold bg-amber-400 text-emerald-950 px-2 py-0.5 rounded-full">
                  Portrait &amp; Landscape
                </span>
              </div>
              <p className="text-xs text-emerald-100">
                Desain hijau resmi berlogo Al Mishbah dengan Foto, Nama, Nomor Induk, dan Alamat Siswa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-emerald-200 hover:text-white rounded-xl hover:bg-emerald-800/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Control Toolbar */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-2xs">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="bg-transparent font-bold text-slate-700 focus:outline-none"
              >
                <option value="">Semua Rombel ({students.length} Santri)</option>
                {classList.map((c) => (
                  <option key={c} value={c}>
                    Kelas {c}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleSelectAll}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl font-bold text-slate-700 transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
              {filteredStudents.every((s) => selectedStudentIds.includes(s.id))
                ? 'Batal Pilih Semua'
                : 'Pilih Semua Santri'}
            </button>

            <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-xl">
              {selectedStudents.length} dari {students.length} Santri Terpilih
            </span>
          </div>

          {/* Layout Options */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-white p-1 rounded-xl border border-slate-200 flex items-center gap-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`px-2.5 py-1 rounded-lg font-bold text-[10px] transition-all cursor-pointer ${
                  orientation === 'portrait'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Model Portrait
              </button>
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`px-2.5 py-1 rounded-lg font-bold text-[10px] transition-all cursor-pointer ${
                  orientation === 'landscape'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Model Landscape
              </button>
            </div>

            <select
              value={displayMode}
              onChange={(e) => setDisplayMode(e.target.value as 'qr_and_barcode' | 'qr_only' | 'barcode_only')}
              className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 focus:outline-emerald-600 shadow-2xs"
            >
              <option value="qr_and_barcode">QR Code + Barcode</option>
              <option value="qr_only">Hanya QR Code 2D</option>
              <option value="barcode_only">Hanya Barcode 1D</option>
            </select>
          </div>
        </div>

        {/* Main Body */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-0">
          {/* Left Student Checkbox List */}
          <div className="lg:col-span-4 border-r border-slate-200 bg-slate-50/70 p-3 overflow-y-auto max-h-[60vh] lg:max-h-none space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 mb-1">
              Daftar Santri untuk Dicetak:
            </div>

            {filteredStudents.map((std) => {
              const isChecked = selectedStudentIds.includes(std.id);
              return (
                <div
                  key={std.id}
                  onClick={() => handleToggleStudent(std.id)}
                  className={`p-2.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                    isChecked
                      ? 'bg-emerald-50/80 border-emerald-300 shadow-2xs'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-emerald-700">
                    {isChecked ? (
                      <CheckSquare className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-300" />
                    )}
                  </div>
                  <img
                    src={std.photoUrl}
                    alt=""
                    className="w-8 h-8 rounded-full object-cover border border-emerald-200 shrink-0"
                  />
                  <div className="flex-1 min-w-0 text-xs">
                    <div className="font-bold text-slate-800 truncate">{std.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {std.className} • {std.id}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Sheet Preview */}
          <div className="lg:col-span-8 p-6 overflow-y-auto bg-slate-200/50 flex flex-col items-center">
            <div className="w-full max-w-2xl mb-4 p-3 rounded-2xl bg-white border border-emerald-200 flex items-center justify-between text-xs text-emerald-900 shadow-2xs">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Klik tombol PDF pada kartu atau unduh semua kartu terpilih (1 file PDF per anak).
                </span>
              </div>
              <span className="font-mono font-bold text-[11px] text-emerald-700 shrink-0">
                {selectedStudents.length} Kartu
              </span>
            </div>

            {selectedStudents.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center text-slate-400 text-xs">
                <QrCode className="w-12 h-12 mb-2 text-slate-300 stroke-1" />
                <p>Pilih setidaknya satu santri di sebelah kiri untuk menghasilkan kartu.</p>
              </div>
            ) : (
              <div className="print-sheet-area flex flex-wrap justify-center gap-4 max-w-3xl">
                {selectedStudents.map((std) => (
                  <div key={std.id} className="relative group flex flex-col items-center gap-2">
                    <StudentQrCard
                      student={std}
                      orientation={orientation}
                      displayMode={displayMode}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        exportStudentIdCardPDF(std, { orientation, schoolProfile, displayMode })
                      }
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      PDF {std.nickName || std.name.split(' ')[0]} ({orientation === 'landscape' ? 'Landscape' : 'Portrait'})
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            Menyiapkan <strong>{selectedStudents.length}</strong> file PDF kartu siswa model{' '}
            <strong>{orientation === 'landscape' ? 'Landscape' : 'Portrait'}</strong>.
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={selectedStudents.length === 0}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Cetak Browser
            </button>
            <button
              type="button"
              onClick={handleDownloadSelectedPDFs}
              disabled={selectedStudents.length === 0 || isExportingBatch}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              {isExportingBatch ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Unduh PDF Per Anak ({selectedStudents.length})
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
