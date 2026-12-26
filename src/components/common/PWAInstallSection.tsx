import React, { useState, useEffect } from 'react';
import { usePWAInstall, useOnlineStatus } from '../../hooks/usePWAInstall';
import { getShareableBaseUrl } from '../../utils/portalLinks';
import { downloadWindowsInstaller } from '../../utils/windowsInstaller';
import {
  Smartphone,
  Monitor,
  Laptop,
  Download,
  Check,
  ExternalLink,
  X,
  WifiOff,
  MoreVertical,
  Share,
  CheckCircle2,
  FolderDown
} from 'lucide-react';

type InstallTab = 'windows' | 'android' | 'ios';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: InstallTab;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  isOpen,
  onClose,
  initialTab
}) => {
  const {
    isInstallable,
    isIOS,
    isAndroid,
    isWindows,
    windowsVersionLabel,
    isDesktop,
    isInIframe,
    install
  } = usePWAInstall();

  const defaultTab: InstallTab =
    initialTab || (isIOS ? 'ios' : isAndroid ? 'android' : 'windows');

  const [activeTab, setActiveTab] = useState<InstallTab>(defaultTab);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab || (isIOS ? 'ios' : isAndroid ? 'android' : 'windows'));
      setFeedback(null);
    }
  }, [isOpen, initialTab, isIOS, isAndroid]);

  if (!isOpen) return null;

  const shareUrl =
    getShareableBaseUrl() || (typeof window !== 'undefined' ? window.location.origin : '');

  const handleNativeInstall = async () => {
    setFeedback(null);
    const outcome = await install();
    if (outcome === 'accepted') {
      setFeedback(
        'Instalasi berhasil dimulai! Ikon aplikasi TK Islam Al Mishbah akan segera muncul di Desktop / Start Menu atau Layar Utama Anda.'
      );
    } else if (outcome === 'dismissed') {
      setFeedback('Instalasi dibatalkan. Anda dapat mencoba lagi kapan saja.');
    } else {
      setFeedback(
        'Prompt instal otomatis browser belum muncul. Gunakan tombol Unduh Installer Windows atau ikuti langkah di bawah ini.'
      );
    }
  };

  const handleDownloadWinInstaller = () => {
    downloadWindowsInstaller(shareUrl || window.location.origin, 'TK Islam Al Mishbah');
    setFeedback(
      'File "Install-TK-Al-Mishbah-Windows.bat" berhasil diunduh! Klik 2x file tersebut untuk memasang ikon aplikasi di Desktop & Start Menu Windows (Win 7 / 8 / 10 / 11).'
    );
  };

  return (
    <div
      className="fixed inset-0 z-[70] overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-emerald-200 overflow-hidden animate-in zoom-in-95 duration-150 my-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="Logo TK Al Mishbah"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl bg-white p-0.5 object-contain shrink-0 shadow-xs"
            />
            <div className="min-w-0">
              <h4 className="font-extrabold text-sm sm:text-base truncate">
                Instal Aplikasi TK Al Mishbah
              </h4>
              <p className="text-[11px] text-emerald-50">
                Mendukung Laptop / PC Windows 7 ke atas, Android &amp; iPhone
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-emerald-100 hover:text-white hover:bg-white/15 rounded-xl cursor-pointer shrink-0"
            aria-label="Tutup panduan instalasi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-slate-700">
          {/* Platform Switcher Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-emerald-50 border border-emerald-200/80 rounded-2xl">
            <button
              type="button"
              onClick={() => setActiveTab('windows')}
              className={`py-2 px-2 rounded-xl font-bold text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'windows'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-emerald-900 hover:bg-white/70'
              }`}
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" />
              <span>Windows 7+ / PC</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('android')}
              className={`py-2 px-2 rounded-xl font-bold text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'android'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-emerald-900 hover:bg-white/70'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>Android</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ios')}
              className={`py-2 px-2 rounded-xl font-bold text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'ios'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-emerald-900 hover:bg-white/70'
              }`}
            >
              <Share className="w-3.5 h-3.5 shrink-0" />
              <span>iPhone / iPad</span>
            </button>
          </div>

          {feedback && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-semibold flex items-start gap-2 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{feedback}</span>
            </div>
          )}

          {isInIframe && shareUrl && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
              <div className="font-bold text-amber-950 flex items-center gap-1.5">
                <ExternalLink className="w-4 h-4 text-amber-700" />
                Buka di Tab Browser Penuh untuk Instalasi 1-Klik
              </div>
              <p className="text-[11px] text-amber-900 leading-relaxed">
                Aplikasi saat ini dibuka di dalam jendela pratinjau. Anda tetap bisa langsung mengunduh <strong>Installer Windows 7+</strong> di bawah ini, atau buka di tab browser penuh agar tombol instal PWA langsung aktif.
              </p>
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-[11px]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Buka di Tab Browser Baru
              </a>
            </div>
          )}

          {/* TAB 1: WINDOWS 7 / 8 / 10 / 11 */}
          {activeTab === 'windows' && (
            <div className="space-y-3.5">
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-emerald-950 flex items-center gap-1.5 text-xs">
                    <Laptop className="w-4 h-4 text-emerald-600" />
                    <span>Kompatibel Windows 7, 8, 8.1, 10 &amp; 11 (32/64-bit)</span>
                  </div>
                  {isWindows && windowsVersionLabel && (
                    <span className="text-[10px] font-bold text-emerald-800 bg-white border border-emerald-200 px-2 py-0.5 rounded-lg shrink-0">
                      Terdeteksi: {windowsVersionLabel}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Pasang aplikasi langsung ke <strong>Desktop &amp; Start Menu Windows</strong> tanpa hak Administrator. Aplikasi berjalan dalam jendela desktop tersendiri (mode aplikasi mandiri) lengkap dengan ikon logo TK Islam Al Mishbah.
                </p>

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  {isInstallable && (
                    <button
                      type="button"
                      onClick={handleNativeInstall}
                      className="flex-1 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-amber-200" />
                      <span>Instal Langsung (1-Klik PWA)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleDownloadWinInstaller}
                    className={`flex-1 px-4 py-2.5 font-extrabold text-xs rounded-xl shadow-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                      isInstallable
                        ? 'bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    <FolderDown className="w-4 h-4 shrink-0" />
                    <span>Unduh Installer Windows 7+ (.bat)</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-slate-900">
                  Cara Instal via File Installer Windows (Win 7 / 8 / 10 / 11):
                </div>
                <ol className="list-decimal pl-4 space-y-1.5 text-[11px] text-slate-600 leading-relaxed">
                  <li>
                    Klik tombol <strong>Unduh Installer Windows 7+ (.bat)</strong> di atas untuk menyimpan file <code className="font-mono text-emerald-800 bg-emerald-50 px-1 rounded">Install-TK-Al-Mishbah-Windows.bat</code>.
                  </li>
                  <li>
                    Buka folder <strong>Downloads</strong> lalu <strong>klik 2 kali (double-click)</strong> file tersebut. (Jika Windows Defender SmartScreen muncul di Win 10/11, klik <strong>More info</strong> lalu <strong>Run anyway</strong>).
                  </li>
                  <li>
                    Installer otomatis mendeteksi Chrome / Edge / Brave / Supermium di PC Anda, memasang ikon <strong>TK Islam Al Mishbah</strong> di <strong>Desktop &amp; Start Menu</strong>, lalu langsung membuka aplikasinya.
                  </li>
                </ol>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="font-bold text-slate-800 text-[11px]">
                  Alternatif Instal Langsung dari Browser Chrome / Edge di Windows:
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Klik ikon <strong>Instal (layar dengan panah ke bawah)</strong> di sisi kanan bilah alamat Chrome/Edge, atau buka menu titik tiga <strong>(&#8942;)</strong> &rarr; <strong>Simpan dan bagikan / Aplikasi</strong> &rarr; <strong>Instal TK Islam Al Mishbah</strong>.
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: ANDROID */}
          {activeTab === 'android' && (
            <div className="space-y-3">
              {isInstallable && !isDesktop && (
                <button
                  type="button"
                  onClick={handleNativeInstall}
                  className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-amber-200" />
                  <span>Instal Sekarang ke Layar Utama Android</span>
                </button>
              )}

              <div className="space-y-2">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <MoreVertical className="w-4 h-4 text-emerald-700" />
                  Langkah Instal di HP Android (Google Chrome):
                </div>
                <ol className="list-decimal pl-4 space-y-1.5 text-xs text-slate-600 leading-relaxed">
                  <li>
                    Pastikan halaman ini dibuka langsung melalui browser <strong>Google Chrome</strong> di HP Android.
                  </li>
                  <li>
                    Ketuk ikon menu titik tiga <strong>(&#8942;)</strong> di pojok kanan atas browser.
                  </li>
                  <li>
                    Pilih menu <strong>Tambahkan ke layar utama</strong> atau <strong>Instal aplikasi</strong>.
                  </li>
                  <li>
                    Konfirmasi <strong>Instal</strong> — ikon aplikasi berlogo resmi <strong>TK Islam Al Mishbah</strong> akan langsung terpasang di HP Anda.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {/* TAB 3: IOS */}
          {activeTab === 'ios' && (
            <div className="space-y-2.5">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Share className="w-4 h-4 text-emerald-700" />
                Langkah Instal di iPhone / iPad (Safari):
              </div>
              <ol className="list-decimal pl-4 space-y-1.5 text-xs text-slate-600 leading-relaxed">
                <li>
                  Ketuk tombol <strong>Bagikan (Share)</strong> di bar bagian bawah Safari.
                </li>
                <li>
                  Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.
                </li>
                <li>
                  Ketuk <strong>Tambah (Add)</strong>. Ikon logo <strong>TK Islam Al Mishbah</strong> akan muncul di layar utama HP Anda.
                </li>
              </ol>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PWAInstallSection: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isDesktop, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [modalInitialTab, setModalInitialTab] = useState<InstallTab>('android');
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);

  // Sembunyikan perintah instal jika aplikasi sudah berjalan dalam mode aplikasi terinstal (standalone)
  if (isInstalled) {
    return null;
  }

  const shareUrl =
    getShareableBaseUrl() || (typeof window !== 'undefined' ? window.location.origin : '');

  const handleAndroidInstallClick = async () => {
    setInstallFeedback(null);
    if (isInstallable && !isDesktop) {
      const outcome = await install();
      if (outcome === 'accepted') {
        setInstallFeedback(
          'Aplikasi TK Islam Al Mishbah sedang diinstal ke layar utama HP Android Anda!'
        );
      } else if (outcome === 'dismissed') {
        setInstallFeedback(
          'Instalasi Android dibatalkan. Anda dapat menekan tombol Instal lagi kapan saja.'
        );
      } else {
        setModalInitialTab(isIOS ? 'ios' : 'android');
        setShowGuideModal(true);
      }
      return;
    }

    setModalInitialTab(isIOS ? 'ios' : 'android');
    setShowGuideModal(true);
  };

  const handleWindowsInstallClick = () => {
    setInstallFeedback(null);
    downloadWindowsInstaller(shareUrl || window.location.origin, 'TK Islam Al Mishbah');
    setInstallFeedback(
      'Installer Windows 7+ (Install-TK-Al-Mishbah-Windows.bat) berhasil diunduh! Klik 2x file tersebut untuk memasang aplikasi di Desktop & Start Menu Windows (Win 7 / 8 / 10 / 11).'
    );
  };

  return (
    <>
      <div className="mt-4 pt-4 border-t border-emerald-100 space-y-2.5">
        {/* 1. Tombol Instal untuk Android */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50/80 border border-emerald-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="Logo Aplikasi TK Islam Al Mishbah"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl border border-emerald-300 bg-white object-contain p-0.5 shadow-2xs shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-emerald-950 truncate">
                Instal Aplikasi di Android
              </div>
              <p className="text-[11px] text-emerald-800/85 leading-snug">
                Pasang ikon logo TK Al Mishbah di layar utama HP Anda.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAndroidInstallClick}
            className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Smartphone className="w-4 h-4 text-amber-200 shrink-0" />
            <span>Instal Android</span>
          </button>
        </div>

        {/* 2. Tombol Instal untuk Windows (Win 7 ke atas) tepat di bawah tombol Android */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-sky-50 to-emerald-50/70 border border-sky-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl border border-sky-300 bg-white text-sky-700 flex items-center justify-center shadow-2xs shrink-0">
              <Monitor className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-slate-900 truncate">
                Instal Aplikasi di Windows (Win 7+)
              </div>
              <p className="text-[11px] text-slate-600 leading-snug">
                Untuk Laptop / PC OS Windows 7, 8, 10 &amp; 11 (Desktop &amp; Start Menu).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleWindowsInstallClick}
            className="px-3.5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            title="Unduh Installer Otomatis untuk Laptop / PC Windows 7 ke atas"
          >
            <Download className="w-4 h-4 text-amber-200 shrink-0" />
            <span>Instal Windows</span>
          </button>
        </div>

        {installFeedback && (
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 font-semibold flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
              <span>{installFeedback}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setModalInitialTab('windows');
                setShowGuideModal(true);
              }}
              className="text-emerald-700 hover:underline font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Panduan
            </button>
          </div>
        )}
      </div>

      <PWAInstallModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        initialTab={modalInitialTab}
      />
    </>
  );
};

export const PWAInstallHeaderButton: React.FC = () => {
  const { isInstalled, isDesktop } = usePWAInstall();
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className="px-2.5 sm:px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
        title="Instal aplikasi TK Al Mishbah di Laptop/PC Windows 7 ke atas atau HP Android/iPhone"
      >
        {isDesktop ? (
          <Monitor className="w-4 h-4 text-amber-200 shrink-0" />
        ) : (
          <Download className="w-4 h-4 text-amber-200 shrink-0" />
        )}
        <span className="hidden md:inline">{isDesktop ? 'Instal PC (Win 7+)' : 'Instal Aplikasi'}</span>
      </button>

      <PWAInstallModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </>
  );
};

export const PWAInstallSidebarCard: React.FC<{ onAfterClick?: () => void }> = ({
  onAfterClick
}) => {
  const { isInstalled, isDesktop } = usePWAInstall();
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={() => {
            setIsModalOpen(true);
            onAfterClick?.();
          }}
          className="w-full p-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/90 hover:bg-emerald-100/80 text-emerald-950 text-left flex items-center justify-between gap-2 transition-all cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              {isDesktop ? <Monitor className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold truncate">
                {isDesktop ? 'Instal di Laptop / PC' : 'Instal Aplikasi'}
              </div>
              <div className="text-[9px] text-emerald-800/80 truncate">
                Windows 7 / 8 / 10 / 11 &amp; HP
              </div>
            </div>
          </div>
          <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black bg-emerald-600 text-white shrink-0">
            Pasang
          </span>
        </button>
      </div>

      <PWAInstallModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Mode Offline — Menampilkan data tersimpan di perangkat.</span>
    </div>
  );
};
