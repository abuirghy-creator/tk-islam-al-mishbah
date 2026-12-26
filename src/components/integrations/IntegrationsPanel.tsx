import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ConnectedDomainItem } from '../../types';
import {
  Globe,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Plus,
  Trash2,
  Search,
  Database,
  Radio,
  Link2,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

interface IntegrationsPanelProps {
  onNavigateTab?: (tabKey: string) => void;
}

interface IntegrationDomainRow {
  id: string;
  name: string;
  category: 'portal' | 'database' | 'external';
  domain: string;
  url: string;
  protocol: string;
  status: 'connected' | 'ready' | 'warning' | 'unconfigured';
  description: string;
  detail: string;
}

interface IntegrationsApiResponse {
  success: boolean;
  activeDomain: string;
  publicDomain: string;
  supabaseDomain: string | null;
  supabaseConnected: boolean;
  realtimeChannelReady: boolean;
  publishedVersion: number;
  connectedClients: number;
  lastCloudSyncAt: string | null;
  domains: IntegrationDomainRow[];
  timestamp: string;
}

type CategoryFilter = 'all' | 'portal' | 'database' | 'external' | 'school';

const sanitizeDomainInput = (raw: string): { host: string; fullUrl: string } | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    const cleanHost = parsed.host.toLowerCase();
    const cleanUrl = `${parsed.protocol}//${cleanHost}${parsed.pathname === '/' ? '' : parsed.pathname}`.replace(
      /\/+$/,
      ''
    );
    return { host: cleanHost, fullUrl: cleanUrl };
  } catch {
    return null;
  }
};

export const IntegrationsPanel: React.FC<IntegrationsPanelProps> = ({ onNavigateTab }) => {
  const {
    schoolProfile,
    updateSchoolProfile,
    canEditSchoolData,
    currentUser,
    realtimeConnected,
    connectedClientsCount,
    publishMeta,
    databaseSyncInfo
  } = useApp();

  const [integrationData, setIntegrationData] = useState<IntegrationsApiResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [newLabel, setNewLabel] = useState<string>('');
  const [newDomain, setNewDomain] = useState<string>('');
  const [newPurpose, setNewPurpose] = useState<string>('Website Resmi Sekolah');
  const [formFeedback, setFormFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isParent = currentUser.role === 'ortu';
  const canManageDomains = canEditSchoolData && !isParent;

  const customDomains: ConnectedDomainItem[] = useMemo(
    () => (Array.isArray(schoolProfile.customDomains) ? schoolProfile.customDomains : []),
    [schoolProfile.customDomains]
  );

  const fetchIntegrations = useCallback(async (isManual = false) => {
    if (isManual) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setLoadError(null);
    try {
      const res = await fetch('/api/integrations', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as IntegrationsApiResponse;
      setIntegrationData(data);
    } catch {
      setLoadError('Tidak dapat memuat status integrasi dari server. Menampilkan data koneksi saat ini.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchIntegrations(false);
  }, [fetchIntegrations]);

  const fallbackDomains = useMemo<IntegrationDomainRow[]>(() => {
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const currentHost = typeof window !== 'undefined' ? window.location.host : 'localhost:3000';
    const publicOrigin = currentOrigin.includes('://ais-dev-')
      ? currentOrigin.replace('://ais-dev-', '://ais-pre-')
      : currentOrigin;
    const publicHost = publicOrigin.replace(/^https?:\/\//i, '');
    const supabaseUrl = databaseSyncInfo.supabaseProjectUrl || '';
    let supabaseHost = 'Belum dikonfigurasi';
    if (supabaseUrl) {
      try {
        supabaseHost = new URL(supabaseUrl).host;
      } catch {
        supabaseHost = supabaseUrl;
      }
    }
    return [
      {
        id: 'portal-public',
        name: 'Domain Portal Publik (Pengguna)',
        category: 'portal',
        domain: publicHost || currentHost,
        url: publicOrigin || currentOrigin,
        protocol: currentOrigin.startsWith('https://') ? 'HTTPS' : 'HTTP',
        status: 'connected',
        description:
          'Domain utama yang digunakan Kepala Sekolah, Guru, Karyawan, dan Wali Murid untuk mengakses aplikasi.',
        detail: `Versi live v${publishMeta.publishedVersion || 1}`
      },
      {
        id: 'supabase-cloud',
        name: 'Database Cloud Supabase',
        category: 'database',
        domain: supabaseHost,
        url: supabaseUrl,
        protocol: 'HTTPS / PostgreSQL',
        status: databaseSyncInfo.supabaseStatus === 'connected' ? 'connected' : 'warning',
        description:
          'Penyimpanan utama data sekolah, akun pengguna, absensi santri & guru, halaqoh, jadwal kerja, serta SPP.',
        detail: databaseSyncInfo.supabaseRealtimeReady
          ? 'Database & Realtime aktif'
          : 'Tersinkron ke cloud'
      }
    ];
  }, [databaseSyncInfo, publishMeta.publishedVersion]);

  const systemDomains = integrationData?.domains || fallbackDomains;

  const combinedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const mappedSystem = systemDomains.map((item) => ({
      ...item,
      isCustom: false as const
    }));

    const mappedCustom = customDomains.map((item) => ({
      id: item.id,
      name: item.label,
      category: 'school' as const,
      domain: item.domain,
      url: `https://${item.domain}`,
      protocol: 'HTTPS',
      status: item.enabled ? ('connected' as const) : ('warning' as const),
      description: item.purpose,
      detail: item.enabled ? 'Domain sekolah aktif' : 'Dinonaktifkan sementara',
      isCustom: true as const,
      enabled: item.enabled
    }));

    const all = [...mappedSystem, ...mappedCustom];
    return all.filter((row) => {
      if (categoryFilter !== 'all' && row.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.domain.toLowerCase().includes(q) ||
        row.description.toLowerCase().includes(q)
      );
    });
  }, [systemDomains, customDomains, categoryFilter, searchQuery]);

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      setFormFeedback({
        type: 'error',
        text: 'Gagal menyalin domain ke clipboard perangkat Anda.'
      });
    }
  };

  const handleAddCustomDomain = (e: React.FormEvent) => {
    e.preventDefault();
    setFormFeedback(null);

    const parsed = sanitizeDomainInput(newDomain);
    if (!parsed) {
      setFormFeedback({
        type: 'error',
        text: 'Masukkan nama domain yang valid, contoh: tkalmishbah.sch.id atau portal.tkalmishbah.sch.id'
      });
      return;
    }

    const labelText = newLabel.trim() || parsed.host;
    const duplicate = customDomains.some((d) => d.domain.toLowerCase() === parsed.host);
    if (duplicate) {
      setFormFeedback({
        type: 'error',
        text: `Domain ${parsed.host} sudah terdaftar di daftar integrasi.`
      });
      return;
    }

    const nextItem: ConnectedDomainItem = {
      id: `dom-${Date.now()}`,
      label: labelText,
      domain: parsed.host,
      purpose: newPurpose.trim() || 'Domain Sekolah Terhubung',
      enabled: true,
      addedAt: new Date().toISOString()
    };

    updateSchoolProfile({
      ...schoolProfile,
      customDomains: [nextItem, ...customDomains]
    });

    setNewLabel('');
    setNewDomain('');
    setNewPurpose('Website Resmi Sekolah');
    setShowAddForm(false);
    setFormFeedback({
      type: 'success',
      text: `Domain ${parsed.host} berhasil dihubungkan dan disimpan ke profil sekolah.`
    });
  };

  const handleToggleCustomDomain = (id: string) => {
    const updated = customDomains.map((item) =>
      item.id === id ? { ...item, enabled: !item.enabled } : item
    );
    updateSchoolProfile({
      ...schoolProfile,
      customDomains: updated
    });
  };

  const handleDeleteCustomDomain = (id: string) => {
    const target = customDomains.find((item) => item.id === id);
    const updated = customDomains.filter((item) => item.id !== id);
    updateSchoolProfile({
      ...schoolProfile,
      customDomains: updated
    });
    setConfirmDeleteId(null);
    if (target) {
      setFormFeedback({
        type: 'success',
        text: `Domain ${target.domain} berhasil dihapus dari daftar integrasi.`
      });
    }
  };

  const formatTimestamp = (iso: string | null | undefined) => {
    if (!iso) return '-';
    try {
      return (
        new Date(iso).toLocaleString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        }) + ' WIB'
      );
    } catch {
      return iso;
    }
  };

  const renderStatusText = (status: IntegrationDomainRow['status']) => {
    switch (status) {
      case 'connected':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            Terhubung
          </span>
        );
      case 'ready':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
            <CheckCircle2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            Siap Digunakan
          </span>
        );
      case 'warning':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Perlu Pemeriksaan
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 whitespace-nowrap">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Belum Terhubung
          </span>
        );
    }
  };

  const activeHostDisplay =
    integrationData?.activeDomain ||
    (typeof window !== 'undefined' ? window.location.host : '-');
  const publicHostDisplay = integrationData?.publicDomain || activeHostDisplay;
  const supabaseHostDisplay =
    integrationData?.supabaseDomain ||
    (databaseSyncInfo.supabaseProjectUrl
      ? databaseSyncInfo.supabaseProjectUrl.replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
      : 'Belum dikonfigurasi');
  const activeCount =
    systemDomains.filter((d) => d.status === 'connected' || d.status === 'ready').length +
    customDomains.filter((d) => d.enabled).length;

  return (
    <div className="space-y-6">
      {/* Top Section Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-medium text-emerald-700">
              Integrasi Sistem · Pemetaan Domain &amp; Layanan Terhubung
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight text-balance">
              Integrasi &amp; Domain Terhubung
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Pantau seluruh domain aktif yang terhubung ke aplikasi sekolah, mulai dari domain portal pengguna, database cloud Supabase, saluran real-time, hingga domain resmi sekolah.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => fetchIntegrations(true)}
              disabled={isRefreshing}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold rounded-xl transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Memeriksa...' : 'Periksa Semua Koneksi'}</span>
            </button>

            {canManageDomains && (
              <button
                type="button"
                onClick={() => {
                  setShowAddForm((prev) => !prev);
                  setFormFeedback(null);
                }}
                className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-semibold rounded-xl transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-emerald-700" />
                <span>Tambah Domain Sekolah</span>
              </button>
            )}
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="mt-6 pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="min-w-0">
            <div className="text-xs text-slate-500">Domain Portal Publik</div>
            <div className="mt-1 flex items-center gap-1.5 min-w-0">
              <span className="text-sm font-semibold text-slate-900 font-mono truncate" title={publicHostDisplay}>
                {publicHostDisplay}
              </span>
              <button
                type="button"
                onClick={() => handleCopy('summary-public', `https://${publicHostDisplay}`)}
                className="p-1 text-slate-400 hover:text-emerald-700 transition-colors shrink-0 cursor-pointer"
                title="Salin alamat domain publik"
              >
                {copiedId === 'summary-public' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            <div className="mt-0.5 text-xs text-slate-500">HTTPS · Akses semua pengguna</div>
          </div>

          <div className="min-w-0">
            <div className="text-xs text-slate-500">Domain Database Supabase</div>
            <div className="mt-1 flex items-center gap-1.5 min-w-0">
              <span className="text-sm font-semibold text-slate-900 font-mono truncate" title={supabaseHostDisplay}>
                {supabaseHostDisplay}
              </span>
              {supabaseHostDisplay !== 'Belum dikonfigurasi' && (
                <button
                  type="button"
                  onClick={() => handleCopy('summary-supabase', `https://${supabaseHostDisplay}`)}
                  className="p-1 text-slate-400 hover:text-emerald-700 transition-colors shrink-0 cursor-pointer"
                  title="Salin domain Supabase"
                >
                  {copiedId === 'summary-supabase' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
            <div className="mt-0.5 text-xs text-emerald-700 font-medium">
              {integrationData?.supabaseConnected || databaseSyncInfo.supabaseStatus === 'connected'
                ? 'Terhubung · Realtime aktif'
                : 'Menunggu sinkronisasi'}
            </div>
          </div>

          <div className="min-w-0">
            <div className="text-xs text-slate-500">Total Domain Terhubung</div>
            <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {activeCount} Domain
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {systemDomains.length} sistem · {customDomains.length} domain sekolah
            </div>
          </div>

          <div className="min-w-0">
            <div className="text-xs text-slate-500">Sinkronisasi Terakhir</div>
            <div className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
              v{integrationData?.publishedVersion || publishMeta.publishedVersion || 1} ·{' '}
              {integrationData?.connectedClients || connectedClientsCount || 1} perangkat
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {formatTimestamp(integrationData?.lastCloudSyncAt || databaseSyncInfo.lastCloudSyncAt)}
            </div>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {(formFeedback || loadError) && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center gap-2.5 ${
            formFeedback?.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {formFeedback?.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          )}
          <span>{formFeedback?.text || loadError}</span>
        </div>
      )}

      {/* Add School / Custom Domain Form */}
      {showAddForm && canManageDomains && (
        <form
          onSubmit={handleAddCustomDomain}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Hubungkan Domain Sekolah Baru</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftarkan domain website resmi, subdomain yayasan, atau domain portal khusus TK Islam Al Mishbah.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Layanan / Label
              </label>
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Contoh: Website Resmi Sekolah"
                className="w-full px-3.5 py-2.5 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Alamat Domain
              </label>
              <input
                type="text"
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value)}
                placeholder="Contoh: portal.tkalmishbah.sch.id"
                required
                className="w-full px-3.5 py-2.5 text-xs font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Fungsi Integrasi
              </label>
              <select
                value={newPurpose}
                onChange={(e) => setNewPurpose(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 text-slate-900 bg-white"
              >
                <option value="Website Resmi Sekolah">Website Resmi Sekolah</option>
                <option value="Domain Portal Khusus (Custom Domain)">
                  Domain Portal Khusus (Custom Domain)
                </option>
                <option value="Portal Yayasan / Pendidikan">Portal Yayasan / Pendidikan</option>
                <option value="Layanan Pembayaran / Keuangan">Layanan Pembayaran / Keuangan</option>
                <option value="Integrasi Lainnya">Integrasi Lainnya</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-xl cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Simpan Domain Terhubung
            </button>
          </div>
        </form>
      )}

      {/* Main Connected Domains Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {/* Toolbar: Segmented Filter & Search */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
            {(
              [
                { id: 'all', label: 'Semua Domain' },
                { id: 'portal', label: 'Portal & Aplikasi' },
                { id: 'database', label: 'Database Cloud' },
                { id: 'external', label: 'Layanan Eksternal' },
                { id: 'school', label: 'Domain Sekolah' }
              ] as Array<{ id: CategoryFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari domain atau layanan..."
              className="w-full pl-9 pr-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 text-slate-800 bg-slate-50/70 focus:bg-white"
            />
          </div>
        </div>

        {/* Table Body */}
        {isLoading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="px-5 py-4 flex items-center justify-between gap-4 animate-pulse">
                <div className="space-y-2 flex-1">
                  <div className="h-3.5 w-48 bg-slate-200 rounded" />
                  <div className="h-3 w-72 bg-slate-100 rounded" />
                </div>
                <div className="h-3.5 w-24 bg-slate-200 rounded" />
              </div>
            ))}
          </div>
        ) : combinedRows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Globe className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">
              {categoryFilter === 'school'
                ? 'Belum ada domain sekolah khusus yang ditambahkan'
                : 'Tidak ada domain yang sesuai pencarian'}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {categoryFilter === 'school'
                ? 'Tambahkan domain website resmi atau subdomain khusus sekolah agar mudah diakses dan dipantau dari satu tempat.'
                : 'Coba ubah kata kunci pencarian atau pilih kategori Semua Domain.'}
            </p>
            {categoryFilter === 'school' && canManageDomains && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(true)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Tambah Domain Sekolah
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-5">Layanan &amp; Keterangan</th>
                  <th className="py-3 px-4">Domain Terhubung</th>
                  <th className="py-3 px-4">Protokol &amp; Info</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {combinedRows.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/80 transition-colors align-top"
                  >
                    <td className="py-4 px-5 max-w-sm">
                      <div className="font-semibold text-slate-900">{row.name}</div>
                      <div className="text-slate-500 mt-0.5 leading-relaxed">
                        {row.description}
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="font-mono font-medium text-slate-800 break-all">
                        {row.domain}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {row.category === 'portal'
                          ? 'Portal Aplikasi'
                          : row.category === 'database'
                          ? 'Database Cloud'
                          : row.category === 'school'
                          ? 'Domain Sekolah'
                          : 'Layanan Eksternal'}
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-700">{row.protocol}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        {row.detail}
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      {renderStatusText(row.status)}
                    </td>

                    <td className="py-4 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {row.url && (
                          <button
                            type="button"
                            onClick={() => handleCopy(row.id, row.url)}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-emerald-800 hover:bg-emerald-50 border border-slate-200 rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer"
                            title="Salin alamat URL"
                          >
                            {copiedId === row.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Tersalin</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Salin</span>
                              </>
                            )}
                          </button>
                        )}

                        {row.url && /^https?:\/\//i.test(row.url) && row.id !== 'supabase-cloud' && (
                          <a
                            href={row.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors inline-flex items-center"
                            title="Buka domain di tab baru"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}

                        {(row.id === 'supabase-cloud' || row.id === 'realtime-channel') &&
                          onNavigateTab && (
                            <button
                              type="button"
                              onClick={() => onNavigateTab('realtime-portal')}
                              className="px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                            >
                              Kelola
                            </button>
                          )}

                        {row.isCustom && canManageDomains && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleCustomDomain(row.id)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                            >
                              {row.enabled ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            {confirmDeleteId === row.id ? (
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomDomain(row.id)}
                                className="px-2.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors cursor-pointer"
                              >
                                Konfirmasi Hapus
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(row.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                                title="Hapus domain"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick Cross-Navigation Footer Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Link2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-600 leading-relaxed">
            <span className="font-semibold text-slate-900">
              Status Koneksi Portal &amp; Cloud Saat Ini:
            </span>{' '}
            Real-time portal {realtimeConnected ? 'aktif' : 'terjeda'} · Database Supabase{' '}
            {integrationData?.supabaseConnected || databaseSyncInfo.supabaseStatus === 'connected'
              ? 'terkoneksi'
              : 'menunggu sinkronisasi'}{' '}
            · Host aktif <span className="font-mono text-slate-800">{activeHostDisplay}</span>.
          </div>
        </div>

        {onNavigateTab && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('realtime-portal')}
              className="px-3.5 py-2 bg-slate-50 hover:bg-emerald-50 text-slate-800 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5 text-emerald-700" />
              <span>Buka Koneksi Real-Time</span>
            </button>
            {!isParent && (
              <button
                type="button"
                onClick={() => onNavigateTab('school-profile')}
                className="px-3.5 py-2 bg-slate-50 hover:bg-emerald-50 text-slate-800 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-emerald-700" />
                <span>Profil Sekolah</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
