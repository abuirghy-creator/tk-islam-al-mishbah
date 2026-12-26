import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ShareSettingsConfig } from '../../types';
import {
  DEFAULT_SHARE_SETTINGS,
  normalizeShareSettings
} from '../../utils/whatsappShare';
import {
  Settings2,
  X,
  Check,
  RotateCcw,
  MessageCircle,
  FileDown,
  Link2,
  Building2,
  FileSignature
} from 'lucide-react';

interface ShareSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  contextLabel?: string;
}

export const ShareSettingsModal: React.FC<ShareSettingsModalProps> = ({
  isOpen,
  onClose,
  contextLabel
}) => {
  const { schoolProfile, updateShareSettings } = useApp();
  const [draft, setDraft] = useState<ShareSettingsConfig>(() =>
    normalizeShareSettings(schoolProfile.shareSettings)
  );
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(normalizeShareSettings(schoolProfile.shareSettings));
      setSavedNotice(false);
    }
  }, [isOpen, schoolProfile.shareSettings]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateShareSettings(draft);
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 650);
  };

  const handleReset = () => {
    setDraft(DEFAULT_SHARE_SETTINGS);
    setSavedNotice(false);
  };

  const insertToken = (
    field: 'announcementHeaderTemplate' | 'mutabaahHeaderTemplate',
    token: string
  ) => {
    setDraft((prev) => ({
      ...prev,
      [field]: `${prev[field]}${prev[field].endsWith(' ') || prev[field].endsWith('\n') ? '' : ' '}${token}`
    }));
  };

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-emerald-200 overflow-hidden my-6 animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/15 rounded-xl text-amber-300">
              <Settings2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">
                Pengaturan Share WhatsApp Orang Tua
              </h3>
              <p className="text-[11px] text-emerald-100">
                {contextLabel ||
                  'Atur format pesan, nomor WA otomatis & perilaku kirim PDF Laporan Mutabaah dan Papan Pengumuman.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-emerald-100 hover:text-white rounded-xl hover:bg-white/10 cursor-pointer"
            aria-label="Tutup pengaturan share"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-5 text-xs max-h-[75vh] overflow-y-auto">
          {savedNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-700" />
              Pengaturan Share WhatsApp berhasil disimpan dan disinkronkan!
            </div>
          )}

          {/* Primary Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 hover:border-emerald-300 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft((p) => ({ ...p, enabled: e.target.checked }))}
                className="mt-0.5 w-4 h-4 accent-emerald-700 rounded cursor-pointer"
              />
              <div>
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                  Aktifkan Tombol Share WhatsApp
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Menampilkan tombol Share ke nomor WA Orang Tua di Papan Pengumuman &amp; Laporan Mutabaah.
                </p>
              </div>
            </label>

            <label className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 hover:border-emerald-300 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.autoDownloadPdfOnShare}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, autoDownloadPdfOnShare: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-emerald-700 rounded cursor-pointer"
              />
              <div>
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <FileDown className="w-3.5 h-3.5 text-emerald-700" />
                  Unduh PDF Otomatis Saat Share
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  File PDF Mutabaah 2 Lembar otomatis terunduh saat membuka chat WA Orang Tua agar siap dilampirkan.
                </p>
              </div>
            </label>

            <label className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 hover:border-emerald-300 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.includePortalLink}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, includePortalLink: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-emerald-700 rounded cursor-pointer"
              />
              <div>
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-emerald-700" />
                  Sertakan Link Portal Wali Murid
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Menambahkan tautan akses portal orang tua di bagian bawah pesan WhatsApp.
                </p>
              </div>
            </label>

            <label className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 hover:border-emerald-300 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.includeSignaturesInMessage}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, includeSignaturesInMessage: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-emerald-700 rounded cursor-pointer"
              />
              <div>
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <FileSignature className="w-3.5 h-3.5 text-emerald-700" />
                  Sertakan Nama Pengesahan Mutabaah
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Menampilkan nama Kepala Sekolah, Guru Kelas &amp; Pengampu Halaqoh pada ringkasan WA.
                </p>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <label className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 hover:border-emerald-300 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.includeSchoolHeader}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, includeSchoolHeader: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-emerald-700 rounded cursor-pointer"
              />
              <div>
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                  Sertakan Identitas &amp; Alamat Sekolah
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Menambahkan footer nama sekolah, alamat, dan kontak resmi.
                </p>
              </div>
            </label>

            <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70">
              <label className="block font-bold text-slate-800 mb-1">
                Kode Negara WhatsApp Otomatis
              </label>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1.5 bg-emerald-100 text-emerald-900 font-mono font-bold rounded-lg">
                  +
                </span>
                <input
                  type="text"
                  value={draft.countryCode}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      countryCode: e.target.value.replace(/[^\d]/g, '').slice(0, 4)
                    }))
                  }
                  placeholder="62"
                  className="w-24 px-3 py-1.5 bg-white border border-slate-200 rounded-xl font-mono font-bold focus:outline-emerald-600"
                />
                <span className="text-[11px] text-slate-500">
                  Contoh: 0812xxx → 62812xxx
                </span>
              </div>
            </div>
          </div>

          {/* Template Editors */}
          <div className="space-y-4 pt-2 border-t border-slate-100">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="font-bold text-slate-800">
                  Template Pembuka — Share Papan Pengumuman
                </label>
                <div className="flex flex-wrap items-center gap-1">
                  {['{{nama_ortu}}', '{{nama_siswa}}', '{{kelas}}', '{{sekolah}}'].map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() => insertToken('announcementHeaderTemplate', tok)}
                      className="px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-mono font-semibold cursor-pointer"
                    >
                      +{tok}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={3}
                value={draft.announcementHeaderTemplate}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, announcementHeaderTemplate: e.target.value }))
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 focus:bg-white leading-relaxed"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="font-bold text-slate-800">
                  Template Pembuka — Share PDF Laporan Mutabaah
                </label>
                <div className="flex flex-wrap items-center gap-1">
                  {['{{nama_ortu}}', '{{nama_siswa}}', '{{kelas}}', '{{halaqoh}}', '{{sekolah}}'].map(
                    (tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() => insertToken('mutabaahHeaderTemplate', tok)}
                        className="px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-mono font-semibold cursor-pointer"
                      >
                        +{tok}
                      </button>
                    )
                  )}
                </div>
              </div>
              <textarea
                rows={3}
                value={draft.mutabaahHeaderTemplate}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, mutabaahHeaderTemplate: e.target.value }))
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 focus:bg-white leading-relaxed"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1.5">
                Template Penutup &amp; Doa Pesan WhatsApp
              </label>
              <textarea
                rows={2}
                value={draft.closingMessageTemplate}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, closingMessageTemplate: e.target.value }))
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 focus:bg-white leading-relaxed"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Default
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" /> Simpan Pengaturan Share
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
