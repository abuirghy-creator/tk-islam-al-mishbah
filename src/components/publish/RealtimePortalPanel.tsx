import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  Power,
  Users,
  Database,
  Clock,
  Globe,
  ShieldCheck,
  Radio,
  Rocket,
  AlertTriangle,
  Cloud,
  Copy,
  Check
} from 'lucide-react';

interface RealtimePortalPanelProps {
  onOpenPublishModal?: () => void;
}

interface SupabaseTableStat {
  connected: boolean;
  count: number | null;
}

interface SupabaseStatusResponse {
  success: boolean;
  connected: boolean;
  realtimeChannelReady: boolean;
  publishedVersion: number;
  connectedClients: number;
  tables: Record<string, SupabaseTableStat>;
  optionalTables?: Record<string, SupabaseTableStat>;
  timestamp: string;
}

const CORE_TABLE_LABELS: Array<{ key: string; label: string }> = [
  { key: 'portal_store', label: 'Data Utama Portal' },
  { key: 'portal_accounts', label: 'Akun Pengguna' },
  { key: 'student_attendance', label: 'Absensi Santri' },
  { key: 'teacher_attendance', label: 'Absensi Guru' },
  { key: 'work_schedules', label: 'Jadwal Kerja' },
  { key: 'portal_updates', label: 'Riwayat Sinkron' }
];

export const RealtimePortalPanel: React.FC<RealtimePortalPanelProps> = ({
  onOpenPublishModal
}) => {
  const {
    currentUser,
    realtimeConnected,
    realtimeEnabled,
    realtimeTransport,
    isActivatingRealtime,
    lastRealtimeActivatedAt,
    connectedClientsCount,
    serverReachable,
    publishMeta,
    lastSyncedEvent,
    databaseSyncInfo,
    isSyncing,
    activateRealtimePortal,
    toggleRealtimePortal,
    pullLatestPublished,
    syncToDatabaseNow
  } = useApp();

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseStatusResponse | null>(null);
  const [isCheckingSupabase, setIsCheckingSupabase] = useState(false);
  const [isSyncingSupabase, setIsSyncingSupabase] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const isParent = currentUser.role === 'ortu';

  const checkSupabaseConnection = useCallback(async (showFeedback = false) => {
    setIsCheckingSupabase(true);
    try {
      const res = await fetch('/api/supabase/status', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as SupabaseStatusResponse;
      setSupabaseStatus(data);
      if (showFeedback) {
        setFeedback({
          type: data.connected ? 'success' : 'error',
          text: data.connected
            ? `Koneksi database Supabase aktif (v${data.publishedVersion}) dengan saluran Real-Time ${
                data.realtimeChannelReady ? 'tersambung' : 'menyiapkan'
              }.`
            : 'Database Supabase belum tersambung penuh. Pastikan tabel utama sudah tersedia.'
        });
      }
    } catch {
      if (showFeedback) {
        setFeedback({
          type: 'error',
          text: 'Gagal memeriksa status koneksi Supabase saat ini. Coba ulangi beberapa saat lagi.'
        });
      }
    } finally {
      setIsCheckingSupabase(false);
    }
  }, []);

  useEffect(() => {
    void checkSupabaseConnection(false);
  }, [checkSupabaseConnection]);

  const formatTimestamp = (iso: string | null) => {
    if (!iso) return '-';
    try {
      return (
        new Date(iso).toLocaleString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        }) + ' WIB'
      );
    } catch {
      return iso;
    }
  };

  const getTransportLabel = () => {
    switch (realtimeTransport) {
      case 'websocket':
        return 'WebSocket Real-Time Push';
      case 'sse':
        return 'Live Stream Portal (SSE)';
      case 'http-live':
        return 'Sinkronisasi Live Online';
      default:
        return 'Belum Tersambung';
    }
  };

  const getSupabaseHost = () => {
    const raw = databaseSyncInfo.supabaseProjectUrl;
    if (!raw) return 'Supabase Cloud';
    try {
      return new URL(raw).host;
    } catch {
      return raw;
    }
  };

  const handleActivateOnline = async () => {
    setFeedback(null);
    const res = await activateRealtimePortal();
    void checkSupabaseConnection(false);
    setFeedback({
      type: res.success ? 'success' : 'error',
      text: res.message
    });
  };

  const handleToggleRealtime = async () => {
    setFeedback(null);
    const res = await toggleRealtimePortal(!realtimeEnabled);
    setFeedback({
      type: res.success ? (realtimeEnabled ? 'info' : 'success') : 'error',
      text: res.message
    });
  };

  const handlePullNow = async () => {
    setFeedback(null);
    const res = await pullLatestPublished();
    void checkSupabaseConnection(false);
    setFeedback({
      type: res.success ? 'success' : 'error',
      text: res.message
    });
  };

  const handleSyncSupabaseNow = async () => {
    setFeedback(null);
    setIsSyncingSupabase(true);
    try {
      const res = await syncToDatabaseNow('Sinkronisasi Manual ke Database Supabase');
      await checkSupabaseConnection(false);
      setFeedback({
        type: res.success ? 'success' : 'error',
        text: res.message
      });
    } finally {
      setIsSyncingSupabase(false);
    }
  };

  const handleCopySqlSetup = async () => {
    try {
      const res = await fetch('/api/database/schema', { cache: 'no-store' });
      const data = (await res.json()) as { success?: boolean; sql?: string };
      if (data.success && data.sql) {
        await navigator.clipboard.writeText(data.sql);
        setCopiedSql(true);
        setFeedback({
          type: 'info',
          text: 'Skema SQL Supabase berhasil disalin. Anda dapat menjalankannya di Supabase SQL Editor untuk mengaktifkan tabel tambahan.'
        });
        setTimeout(() => setCopiedSql(false), 3000);
      } else {
        setFeedback({
          type: 'error',
          text: 'Skema SQL tidak ditemukan di server.'
        });
      }
    } catch {
      setFeedback({
        type: 'error',
        text: 'Gagal menyalin skema SQL Supabase.'
      });
    }
  };

  const isSupabaseConnected =
    Boolean(supabaseStatus?.connected) || databaseSyncInfo.supabaseStatus === 'connected';
  const isSupabaseRealtimeReady =
    Boolean(supabaseStatus?.realtimeChannelReady) ||
    Boolean(databaseSyncInfo.supabaseRealtimeReady);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 rounded-3xl p-6 text-white shadow-lg border border-emerald-400/40 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="p-1.5 bg-white/15 rounded-lg text-amber-200">
              <Radio className="w-5 h-5" />
            </span>
            <span className="text-xs uppercase font-bold tracking-wider text-emerald-50">
              Koneksi Real-Time Portal • Semua Pengguna
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                realtimeConnected
                  ? 'bg-white text-emerald-700'
                  : 'bg-amber-400 text-slate-950'
              }`}
            >
              {realtimeConnected ? 'ONLINE AKTIF' : 'OFFLINE / JEDA'}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            Aktifkan &amp; Onlinekan Koneksi Real-Time Portal
          </h2>
          <p className="text-xs sm:text-sm text-emerald-50 max-w-2xl leading-relaxed">
            Koneksi real-time berjalan otomatis untuk <strong>Pemilik Akun, Kepala Sekolah, Guru, Karyawan, Wali Murid, dan seluruh pengunjung aplikasi</strong> sehingga absensi, halaqoh, SPP, dan pengumuman selalu sinkron langsung di semua perangkat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full lg:w-auto">
          <button
            type="button"
            onClick={handleActivateOnline}
            disabled={isActivatingRealtime}
            className="flex-1 lg:flex-none px-5 py-3 bg-amber-400 hover:bg-amber-300 disabled:opacity-65 text-emerald-950 font-extrabold text-xs sm:text-sm rounded-2xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {isActivatingRealtime ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Power className="w-4 h-4" />
            )}
            <span>
              {isActivatingRealtime
                ? 'Mengaktifkan Koneksi...'
                : realtimeConnected
                ? 'Pastikan Online & Sinkronkan'
                : 'Onlinekan Koneksi Real-Time Sekarang'}
            </span>
          </button>
        </div>
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-start gap-3 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-sky-50 border-sky-200 text-sky-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main Activation Control Card */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-emerald-200/80 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                realtimeConnected
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                  : 'bg-amber-50 border-amber-300 text-amber-600'
              }`}
            >
              {realtimeConnected ? (
                <Wifi className="w-6 h-6" />
              ) : (
                <WifiOff className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Status Koneksi Real-Time Portal
                </h3>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                    realtimeConnected
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      realtimeConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                    }`}
                  />
                  {realtimeConnected ? 'ONLINE • Real-Time Aktif' : 'Offline / Terjeda'}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Akun aktif saat ini: <strong>{currentUser.name}</strong> (@{currentUser.username}) • Jalur koneksi:{' '}
                <strong className="text-emerald-700">{getTransportLabel()}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleActivateOnline}
              disabled={isActivatingRealtime}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl shadow-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Wifi className={`w-4 h-4 ${isActivatingRealtime ? 'animate-pulse' : ''}`} />
              <span>
                {isActivatingRealtime
                  ? 'Menghubungkan...'
                  : 'Aktifkan / Onlinekan Portal'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleRealtime}
              disabled={isActivatingRealtime}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                realtimeEnabled
                  ? 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{realtimeEnabled ? 'Jeda Sementara' : 'Hidupkan Otomatis'}</span>
            </button>
          </div>
        </div>

        {/* Status Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80">
            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700">
              <span>Jalur Real-Time</span>
              <Globe className="w-4 h-4" />
            </div>
            <div className="text-sm font-extrabold text-emerald-950 mt-1.5">
              {realtimeConnected ? 'Tersambung Online' : 'Terputus'}
            </div>
            <div className="text-[11px] text-emerald-800/80 mt-0.5">
              {getTransportLabel()}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200/80">
            <div className="flex items-center justify-between text-[11px] font-bold text-teal-700">
              <span>Perangkat Online</span>
              <Users className="w-4 h-4" />
            </div>
            <div className="text-sm font-extrabold text-teal-950 mt-1.5">
              {connectedClientsCount || 1} Perangkat Aktif
            </div>
            <div className="text-[11px] text-teal-800/80 mt-0.5">
              HP Android, Windows &amp; Web
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200/80">
            <div className="flex items-center justify-between text-[11px] font-bold text-sky-700">
              <span>Cloud Database</span>
              <Database className="w-4 h-4" />
            </div>
            <div className="text-sm font-extrabold text-sky-950 mt-1.5">
              {isSupabaseConnected
                ? 'Supabase Terkoneksi'
                : serverReachable
                ? 'Server Portal Online'
                : 'Mode Cadangan Lokal'}
            </div>
            <div className="text-[11px] text-sky-800/80 mt-0.5">
              Versi Live: v{supabaseStatus?.publishedVersion || publishMeta.publishedVersion || 1}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
              <span>Aktivitas Sinkron</span>
              <Clock className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-sm font-extrabold text-slate-900 mt-1.5 truncate">
              {lastSyncedEvent
                ? lastSyncedEvent.actionLabel
                : publishMeta.lastActionLabel || 'Sinkron Otomatis'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {lastRealtimeActivatedAt
                ? `Diaktifkan: ${formatTimestamp(lastRealtimeActivatedAt)}`
                : publishMeta.lastPublishedAt
                ? formatTimestamp(publishMeta.lastPublishedAt)
                : 'Siap menerima pembaruan'}
            </div>
          </div>
        </div>

        {/* Universal Access Info & Quick Actions */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700 shrink-0 mt-0.5">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="text-xs text-slate-600 leading-relaxed">
              <div className="font-extrabold text-slate-800 mb-0.5">
                Berlaku Otomatis untuk Semua Pengguna (Pemilik, Guru, Karyawan &amp; Wali Murid)
              </div>
              Setiap perangkat yang membuka aplikasi langsung terhubung secara real-time ke server portal &amp; database cloud tanpa menunggu Pemilik Akun sedang online. Jika jaringan sempat terputus, klik tombol <strong>Aktifkan / Onlinekan Portal</strong> di atas untuk langsung menyambungkan kembali.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePullNow}
              disabled={isSyncing}
              className="px-4 py-2.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Menarik Data...' : 'Tarik Data Terbaru'}</span>
            </button>

            {!isParent && onOpenPublishModal && (
              <button
                type="button"
                onClick={onOpenPublishModal}
                className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Rocket className="w-3.5 h-3.5 text-amber-300" />
                <span>Kelola Publish &amp; Backup</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Dedicated Supabase Cloud Database Connection Card */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-emerald-200/80 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                isSupabaseConnected
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                  : 'bg-amber-50 border-amber-300 text-amber-600'
              }`}
            >
              <Cloud className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Koneksi Database Cloud Supabase
                </h3>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                    isSupabaseConnected
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isSupabaseConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                    }`}
                  />
                  {isSupabaseConnected ? 'Terkoneksi ke Supabase' : 'Menunggu Sinkronisasi'}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Host Cloud: <strong className="text-slate-800">{getSupabaseHost()}</strong> • Saluran Supabase Realtime:{' '}
                <strong className={isSupabaseRealtimeReady ? 'text-emerald-700' : 'text-amber-700'}>
                  {isSupabaseRealtimeReady ? 'Aktif & Tersambung' : 'Menyiapkan...'}
                </strong>
                {databaseSyncInfo.lastCloudSyncAt && (
                  <>
                    {' '}• Sinkron terakhir: <strong>{formatTimestamp(databaseSyncInfo.lastCloudSyncAt)}</strong>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isParent && (
              <button
                type="button"
                onClick={handleSyncSupabaseNow}
                disabled={isSyncingSupabase}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Database className={`w-3.5 h-3.5 ${isSyncingSupabase ? 'animate-pulse' : ''}`} />
                <span>
                  {isSyncingSupabase ? 'Menyinkronkan...' : 'Hubungkan & Sinkronkan Supabase'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => checkSupabaseConnection(true)}
              disabled={isCheckingSupabase}
              className="px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingSupabase ? 'animate-spin' : ''}`} />
              <span>{isCheckingSupabase ? 'Memeriksa...' : 'Cek Koneksi Supabase'}</span>
            </button>

            {!isParent && (
              <button
                type="button"
                onClick={handleCopySqlSetup}
                className="px-3.5 py-2.5 bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedSql ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedSql ? 'SQL Tersalin' : 'Salin SQL Setup'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Supabase Tables Overview */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {CORE_TABLE_LABELS.map((item) => {
            const stat = supabaseStatus?.tables?.[item.key];
            const ok = stat ? stat.connected : isSupabaseConnected;
            return (
              <div
                key={item.key}
                className={`p-3.5 rounded-2xl border ${
                  ok
                    ? 'bg-emerald-50/50 border-emerald-200/80'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold text-slate-700 truncate">
                    {item.label}
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      ok ? 'bg-emerald-500' : 'bg-amber-400'
                    }`}
                  />
                </div>
                <div className="text-lg font-extrabold text-slate-900 mt-1">
                  {stat && stat.count !== null ? stat.count.toLocaleString('id-ID') : '-'}
                </div>
                <div className="text-[10px] font-semibold text-slate-500 mt-0.5 truncate">
                  {ok ? 'Tersinkron' : 'Belum aktif'}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
