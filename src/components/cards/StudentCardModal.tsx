import React, { useState } from 'react';
import { Student } from '../../types';
import { StudentQrCard } from './StudentQrCard';
import { useApp } from '../../context/AppContext';
import { exportStudentIdCardPDF } from '../../services/pdfService';
import { X, Printer, QrCode, Download, Loader2 } from 'lucide-react';

interface StudentCardModalProps {
  student: Student;
  onClose: () => void;
  initialOrientation?: 'portrait' | 'landscape';
}

export const StudentCardModal: React.FC<StudentCardModalProps> = ({
  student,
  onClose,
  initialOrientation = 'portrait'
}) => {
  const { schoolProfile } = useApp();
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(initialOrientation);
  const [displayMode, setDisplayMode] = useState<'qr_and_barcode' | 'qr_only' | 'barcode_only'>('qr_and_barcode');
  const [isExporting, setIsExporting] = useState(false);

  const handleDownloadPDF = async () => {
    setIsExporting(true);
    try {
      await exportStudentIdCardPDF(student, {
        orientation,
        schoolProfile,
        displayMode
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-white/15 text-emerald-100 rounded-xl">
              <QrCode className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm">
                Cetak Kartu Siswa (PDF Per Anak)
              </h3>
              <p className="text-[11px] text-emerald-100">
                Desain hijau resmi berlogo Al Mishbah — pilih model Portrait atau Landscape
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-emerald-100 hover:text-white rounded-lg hover:bg-emerald-700/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar & Customization Options */}
        <div className="p-4 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Orientation switch */}
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-600 text-[11px]">Model Kartu:</span>
            <div className="bg-white p-1 rounded-xl border border-slate-200 flex items-center gap-1">
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`px-3 py-1.5 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                  orientation === 'portrait'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Portrait
              </button>
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`px-3 py-1.5 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                  orientation === 'landscape'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Landscape
              </button>
            </div>
          </div>

          {/* Display Mode switch */}
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-600 text-[11px]">Kode Scan:</span>
            <select
              value={displayMode}
              onChange={(e) => setDisplayMode(e.target.value as 'qr_and_barcode' | 'qr_only' | 'barcode_only')}
              className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 focus:outline-emerald-600"
            >
              <option value="qr_and_barcode">QR Code + Barcode</option>
              <option value="qr_only">Hanya QR Code 2D</option>
              <option value="barcode_only">Hanya Barcode 1D</option>
            </select>
          </div>
        </div>

        {/* Card Viewport Area */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center bg-slate-100/60">
          <div className="print-card-wrapper">
            <StudentQrCard
              student={student}
              orientation={orientation}
              displayMode={displayMode}
            />
          </div>

          <div className="mt-4 p-3 bg-white rounded-2xl border border-emerald-200 shadow-2xs text-center max-w-sm text-[11px] text-slate-600">
            Menampilkan <strong className="text-emerald-800">Foto, Nama, Nomor Induk, &amp; Alamat</strong> dengan desain hijau resmi berlogo Al Mishbah.
          </div>
        </div>

        {/* Modal Actions */}
        <div className="p-4 bg-white border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak Langsung
          </button>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={isExporting}
              onClick={handleDownloadPDF}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              {isExporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Unduh PDF ({orientation === 'landscape' ? 'Landscape' : 'Portrait'})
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
