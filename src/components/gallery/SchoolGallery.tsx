import React, { useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { GalleryItem, Announcement } from '../../types';
import { compressImageFile } from '../../utils/imageCompressor';
import {
  Image,
  Video,
  Bell,
  Play,
  X,
  Plus,
  Check,
  Pencil,
  Trash2,
  Upload,
  Camera,
  MessageCircle,
  Settings2
} from 'lucide-react';
import { ShareSettingsModal } from '../common/ShareSettingsModal';
import { WhatsAppParentShareModal } from '../common/WhatsAppParentShareModal';
import { normalizeShareSettings } from '../../utils/whatsappShare';

type MediaFilter = 'all' | 'photo' | 'video';

const getBadgeColorByCategory = (category: Announcement['category']): string => {
  switch (category) {
    case 'Penting':
      return 'bg-rose-100 text-rose-800';
    case 'SPP & Keuangan':
      return 'bg-amber-100 text-amber-800';
    case 'Akademik':
      return 'bg-sky-100 text-sky-800';
    default:
      return 'bg-emerald-100 text-emerald-800';
  }
};

export const SchoolGallery: React.FC = () => {
  const {
    gallery,
    announcements,
    currentUser,
    schoolProfile,
    addAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
    addGalleryItem,
    deleteGalleryItem,
    canEditSchoolData
  } = useApp();

  const isPersonnel = currentUser.role !== 'ortu';
  const shareSettings = useMemo(
    () => normalizeShareSettings(schoolProfile.shareSettings),
    [schoolProfile.shareSettings]
  );

  const [shareAnnouncement, setShareAnnouncement] = useState<Announcement | null>(null);
  const [isShareSettingsOpen, setIsShareSettingsOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<'gallery' | 'announcements'>('gallery');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [activeMediaModal, setActiveMediaModal] = useState<GalleryItem | null>(null);

  // Announcement Create / Edit modal state
  const [isAnnModalOpen, setIsAnnModalOpen] = useState(false);
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annCategory, setAnnCategory] = useState<Announcement['category']>('Kegiatan');
  const [annContent, setAnnContent] = useState('');
  const [confirmDeleteAnnId, setConfirmDeleteAnnId] = useState<string | null>(null);

  // Add Gallery Activity Item modal state
  const [isAddMediaOpen, setIsAddMediaOpen] = useState(false);
  const [mediaType, setMediaType] = useState<'photo' | 'video'>('photo');
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaDescription, setMediaDescription] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [videoDuration, setVideoDuration] = useState('01:30');
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [confirmDeleteMediaId, setConfirmDeleteMediaId] = useState<string | null>(null);
  const mediaFileInputRef = useRef<HTMLInputElement | null>(null);

  // Keep only Foto & Video Kegiatan (exclude any legacy Manasik Haji or Pentas Seni entries)
  const activityGallery = useMemo(() => {
    return gallery.filter((item) => {
      const cat = String(item.category || '').toLowerCase();
      const title = String(item.title || '').toLowerCase();
      if (cat.includes('manasik') || cat.includes('pentas')) return false;
      if (title.includes('manasik haji') || title.includes('pentas seni')) return false;
      return true;
    });
  }, [gallery]);

  const filteredGallery = useMemo(() => {
    if (mediaFilter === 'all') return activityGallery;
    return activityGallery.filter((item) => item.type === mediaFilter);
  }, [activityGallery, mediaFilter]);

  const openCreateAnnouncement = () => {
    setEditingAnnId(null);
    setAnnTitle('');
    setAnnCategory('Kegiatan');
    setAnnContent('');
    setIsAnnModalOpen(true);
  };

  const openEditAnnouncement = (ann: Announcement) => {
    setEditingAnnId(ann.id);
    setAnnTitle(ann.title);
    setAnnCategory(ann.category);
    setAnnContent(ann.content);
    setConfirmDeleteAnnId(null);
    setIsAnnModalOpen(true);
  };

  const handleSaveAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSchoolData) return;
    if (!annTitle.trim() || !annContent.trim()) return;

    const badgeColor = getBadgeColorByCategory(annCategory);

    if (editingAnnId) {
      updateAnnouncement(editingAnnId, {
        title: annTitle.trim(),
        category: annCategory,
        content: annContent.trim(),
        badgeColor
      });
    } else {
      addAnnouncement({
        title: annTitle.trim(),
        category: annCategory,
        author: currentUser.name,
        content: annContent.trim(),
        badgeColor
      });
    }

    setEditingAnnId(null);
    setAnnTitle('');
    setAnnContent('');
    setIsAnnModalOpen(false);
  };

  const handleUploadPhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaError(null);

    if (file.type.startsWith('image/')) {
      try {
        const compressed = await compressImageFile(file, {
          maxSize: 800,
          quality: 0.82
        });
        setMediaType('photo');
        setMediaUrl(compressed);
      } catch {
        setMediaError('Gagal memproses file foto. Silakan coba gambar lain.');
      }
    } else if (file.type.startsWith('video/')) {
      if (file.size > 4 * 1024 * 1024) {
        setMediaError('Ukuran file video langsung maksimal 4 MB, atau tempel tautan URL video.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setMediaType('video');
          setMediaUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } else {
      setMediaError('Harap pilih file foto (JPG/PNG/WebP) atau video (MP4).');
    }
    e.target.value = '';
  };

  const handleSaveGalleryItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSchoolData) return;
    if (!mediaTitle.trim() || !mediaUrl.trim()) {
      setMediaError('Judul dan file atau URL foto/video kegiatan wajib diisi.');
      return;
    }

    addGalleryItem({
      title: mediaTitle.trim(),
      description:
        mediaDescription.trim() || 'Dokumentasi kegiatan harian santri TK Islam Al Mishbah.',
      type: mediaType,
      mediaUrl: mediaUrl.trim(),
      videoDuration: mediaType === 'video' ? videoDuration.trim() || '02:00' : undefined,
      category: 'Kegiatan'
    });

    setMediaTitle('');
    setMediaDescription('');
    setMediaUrl('');
    setMediaError(null);
    setIsAddMediaOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 rounded-3xl p-6 text-white shadow-lg border border-emerald-400/40 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 bg-white/15 rounded-lg text-amber-200">
              <Image className="w-5 h-5" />
            </span>
            <span className="text-xs uppercase font-bold tracking-wider text-amber-200">
              Dokumentasi Kegiatan &amp; Pengumuman
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold">
            Galeri Foto &amp; Video Kegiatan dan Papan Pengumuman
          </h2>
          <p className="text-xs sm:text-sm text-emerald-50 max-w-xl mt-1">
            Dokumentasi foto dan video kegiatan belajar santri sehari-hari serta papan pengumuman resmi TK Islam Al Mishbah.
          </p>
        </div>

        {/* Tab switch */}
        <div className="bg-black/25 p-1.5 rounded-2xl border border-white/15 flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'gallery'
                ? 'bg-white text-emerald-900 shadow-md'
                : 'text-emerald-100 hover:text-white hover:bg-white/10'
            }`}
          >
            <Image className="w-4 h-4" /> Galeri Foto &amp; Video Kegiatan
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('announcements')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'announcements'
                ? 'bg-white text-emerald-900 shadow-md'
                : 'text-emerald-100 hover:text-white hover:bg-white/10'
            }`}
          >
            <Bell className="w-4 h-4" /> Papan Pengumuman
          </button>
        </div>
      </div>

      {/* TAB 1: GALERI FOTO & VIDEO KEGIATAN */}
      {activeTab === 'gallery' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Activity media filter controls */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: 'all', label: `Semua Kegiatan (${activityGallery.length})` },
                  {
                    key: 'photo',
                    label: `Foto Kegiatan (${activityGallery.filter((i) => i.type === 'photo').length})`
                  },
                  {
                    key: 'video',
                    label: `Video Kegiatan (${activityGallery.filter((i) => i.type === 'video').length})`
                  }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setMediaFilter(opt.key)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    mediaFilter === opt.key
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'bg-white text-slate-600 hover:bg-emerald-50 hover:text-emerald-900 border border-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {canEditSchoolData && (
              <button
                type="button"
                onClick={() => {
                  setMediaError(null);
                  setIsAddMediaOpen(true);
                }}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Tambah Foto / Video Kegiatan
              </button>
            )}
          </div>

          {filteredGallery.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-2">
              <Camera className="w-10 h-10 text-emerald-300 mx-auto" />
              <div className="text-sm font-bold text-slate-800">
                Belum ada foto atau video kegiatan pada filter ini
              </div>
              <p className="text-xs text-slate-500">
                Tambahkan dokumentasi foto atau video kegiatan belajar santri untuk ditampilkan kepada guru dan wali murid.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredGallery.map((item) => {
                const isConfirmingDelete = confirmDeleteMediaId === item.id;
                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-3xl overflow-hidden border border-slate-200 shadow-xs hover:shadow-md hover:border-emerald-300 transition-all group flex flex-col"
                  >
                    {/* Media Thumbnail */}
                    <div
                      onClick={() => setActiveMediaModal(item)}
                      className="relative aspect-16/10 bg-emerald-950 overflow-hidden cursor-pointer"
                    >
                      {item.type === 'video' ? (
                        <div className="w-full h-full relative flex items-center justify-center bg-emerald-950">
                          <video
                            src={item.mediaUrl}
                            className="w-full h-full object-cover opacity-80"
                          />
                          <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                            <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                              <Play className="w-5 h-5 fill-white ml-0.5" />
                            </div>
                          </div>
                          <span className="absolute bottom-2 right-2 bg-black/75 px-2 py-0.5 rounded text-[10px] text-white font-mono tabular-nums">
                            {item.videoDuration || '02:00'}
                          </span>
                        </div>
                      ) : (
                        <img
                          src={item.mediaUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      )}

                      <span className="absolute top-3 left-3 bg-emerald-900/85 backdrop-blur-md text-emerald-100 text-[10px] font-bold px-2.5 py-1 rounded-lg">
                        {item.type === 'video' ? 'Video Kegiatan' : 'Foto Kegiatan'}
                      </span>
                    </div>

                    {/* Content */}
                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div
                        onClick={() => setActiveMediaModal(item)}
                        className="cursor-pointer"
                      >
                        <div className="text-[11px] text-slate-400 font-medium mb-1">
                          {item.date}
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                          {item.title}
                        </h3>
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                      </div>

                      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveMediaModal(item)}
                          className="text-[11px] text-emerald-700 hover:text-emerald-900 font-bold cursor-pointer"
                        >
                          {item.type === 'video' ? 'Putar Video →' : 'Lihat Foto Penuh →'}
                        </button>

                        {canEditSchoolData && !isConfirmingDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMediaId(item.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="Hapus item galeri ini"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {canEditSchoolData && isConfirmingDelete && (
                        <div className="mt-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-rose-800">Hapus dokumentasi?</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteMediaId(null)}
                              className="px-2 py-1 bg-white border border-slate-200 text-slate-700 font-semibold rounded-lg cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteGalleryItem(item.id);
                                setConfirmDeleteMediaId(null);
                              }}
                              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg cursor-pointer"
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PAPAN PENGUMUMAN RESMI */}
      {activeTab === 'announcements' && (
        <div className="bg-white rounded-3xl p-6 shadow-xs border border-slate-200 space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                <Bell className="w-5 h-5 text-emerald-600" />
                Maklumat &amp; Pengumuman Resmi TK Al Mishbah
              </h3>
              <p className="text-xs text-slate-500">
                Pemberitahuan akademik, jadwal kegiatan, dan surat edaran sekolah.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isPersonnel && (
                <button
                  type="button"
                  onClick={() => setIsShareSettingsOpen(true)}
                  className="px-3.5 py-2.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Settings2 className="w-4 h-4 text-emerald-700" /> Pengaturan Share
                </button>
              )}
              {canEditSchoolData && (
                <button
                  type="button"
                  onClick={openCreateAnnouncement}
                  className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" /> Buat Pengumuman Baru
                </button>
              )}
            </div>
          </div>

          {announcements.length === 0 ? (
            <div className="py-10 text-center space-y-3 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
              <Bell className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">
                Belum ada pengumuman di papan pengumuman
              </div>
              {canEditSchoolData && (
                <button
                  type="button"
                  onClick={openCreateAnnouncement}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Buat Pengumuman Pertama
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {announcements.map((ann) => {
                const isConfirming = confirmDeleteAnnId === ann.id;
                return (
                  <div
                    key={ann.id}
                    className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-emerald-300 hover:shadow-xs transition-all space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg ${ann.badgeColor}`}>
                          {ann.category}
                        </span>
                        <span className="text-[11px] text-slate-500 font-medium">
                          {ann.date} · Oleh: {ann.author}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {isPersonnel && shareSettings.enabled && (
                          <button
                            type="button"
                            onClick={() => setShareAnnouncement(ann)}
                            className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            title="Bagikan pengumuman langsung ke nomor WhatsApp orang tua siswa"
                          >
                            <MessageCircle className="w-3 h-3 text-amber-300" /> Share WA Ortu
                          </button>
                        )}
                        {canEditSchoolData && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditAnnouncement(ann)}
                              className="px-2.5 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Pencil className="w-3 h-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteAnnId(isConfirming ? null : ann.id)
                              }
                              className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Trash2 className="w-3 h-3" /> Hapus
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900">{ann.title}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                      {ann.content}
                    </p>

                    {canEditSchoolData && isConfirming && (
                      <div className="mt-2 p-3 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-rose-900">
                          Hapus pengumuman &ldquo;{ann.title}&rdquo; dari papan pengumuman?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAnnId(null)}
                            className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold rounded-lg cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteAnnouncement(ann.id);
                              setConfirmDeleteAnnId(null);
                            }}
                            className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg cursor-pointer"
                          >
                            Ya, Hapus Pengumuman
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MEDIA PREVIEW MODAL */}
      {activeMediaModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="p-4 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-800 text-sm">{activeMediaModal.title}</h4>
                <span className="text-[11px] text-slate-500">
                  {activeMediaModal.type === 'video' ? 'Video Kegiatan' : 'Foto Kegiatan'} ·{' '}
                  {activeMediaModal.date}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveMediaModal(null)}
                className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-black flex items-center justify-center min-h-[300px]">
              {activeMediaModal.type === 'video' ? (
                <video
                  src={activeMediaModal.mediaUrl}
                  controls
                  autoPlay
                  className="max-h-[450px] w-full rounded-xl"
                />
              ) : (
                <img
                  src={activeMediaModal.mediaUrl}
                  alt={activeMediaModal.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[450px] w-full object-contain rounded-xl"
                />
              )}
            </div>

            <div className="p-5 text-xs text-slate-600 leading-relaxed bg-white">
              {activeMediaModal.description}
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT ANNOUNCEMENT MODAL */}
      {isAnnModalOpen && canEditSchoolData && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="p-5 bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Bell className="w-5 h-5 text-amber-300" />
                {editingAnnId ? 'Edit Pengumuman' : 'Buat Pengumuman Baru'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsAnnModalOpen(false);
                  setEditingAnnId(null);
                }}
                className="p-1 text-emerald-100 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAnnouncement} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Judul Pengumuman</label>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Contoh: Jadwal Kegiatan Semester Genap..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Kategori</label>
                <select
                  value={annCategory}
                  onChange={(e) => setAnnCategory(e.target.value as Announcement['category'])}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 font-bold"
                >
                  <option value="Kegiatan">Kegiatan Siswa</option>
                  <option value="Penting">Penting / Darurat</option>
                  <option value="Akademik">Akademik &amp; Kalender</option>
                  <option value="SPP & Keuangan">SPP &amp; Keuangan</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Isi Maklumat / Pesan</label>
                <textarea
                  rows={4}
                  required
                  value={annContent}
                  onChange={(e) => setAnnContent(e.target.value)}
                  placeholder="Tuliskan detail maklumat resmi dari sekolah..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 focus:bg-white"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAnnModalOpen(false);
                    setEditingAnnId(null);
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {editingAnnId ? 'Simpan Perubahan' : 'Publikasikan Pengumuman'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD GALLERY ACTIVITY ITEM MODAL */}
      {isAddMediaOpen && canEditSchoolData && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="p-5 bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Camera className="w-5 h-5 text-amber-300" />
                Tambah Foto / Video Kegiatan
              </h3>
              <button
                type="button"
                onClick={() => setIsAddMediaOpen(false)}
                className="p-1 text-emerald-100 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveGalleryItem} className="p-6 space-y-4 text-xs">
              {mediaError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
                  {mediaError}
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Jenis Dokumentasi</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMediaType('photo')}
                    className={`py-2 px-3 rounded-xl font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      mediaType === 'photo'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <Image className="w-3.5 h-3.5" /> Foto Kegiatan
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaType('video')}
                    className={`py-2 px-3 rounded-xl font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      mediaType === 'video'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" /> Video Kegiatan
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Judul Kegiatan</label>
                <input
                  type="text"
                  required
                  value={mediaTitle}
                  onChange={(e) => setMediaTitle(e.target.value)}
                  placeholder="Contoh: Kegiatan Menggambar & Mewarnai Kaligrafi..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Upload File atau Masukkan URL {mediaType === 'video' ? 'Video' : 'Foto'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={mediaUrl}
                    onChange={(e) => setMediaUrl(e.target.value)}
                    placeholder={
                      mediaType === 'video'
                        ? 'https://.../video-kegiatan.mp4 atau pilih file'
                        : 'Tempel URL foto atau unggah dari perangkat...'
                    }
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 focus:bg-white"
                  />
                  <input
                    ref={mediaFileInputRef}
                    type="file"
                    accept={mediaType === 'video' ? 'video/*' : 'image/*'}
                    onChange={handleUploadPhotoFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => mediaFileInputRef.current?.click()}
                    className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" /> File
                  </button>
                </div>
              </div>

              {mediaType === 'video' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Durasi Video</label>
                  <input
                    type="text"
                    value={videoDuration}
                    onChange={(e) => setVideoDuration(e.target.value)}
                    placeholder="02:15"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 focus:bg-white"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Deskripsi Kegiatan</label>
                <textarea
                  rows={3}
                  value={mediaDescription}
                  onChange={(e) => setMediaDescription(e.target.value)}
                  placeholder="Ceritakan singkat kegiatan santri..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-emerald-600 focus:bg-white"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddMediaOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" /> Simpan ke Galeri
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* WHATSAPP PARENT SHARE MODAL */}
      <WhatsAppParentShareModal
        isOpen={Boolean(shareAnnouncement)}
        onClose={() => setShareAnnouncement(null)}
        onOpenSettings={() => setIsShareSettingsOpen(true)}
        mode="announcement"
        announcement={shareAnnouncement}
      />

      {/* SHARE SETTINGS MODAL */}
      <ShareSettingsModal
        isOpen={isShareSettingsOpen}
        onClose={() => setIsShareSettingsOpen(false)}
        contextLabel="Atur template pesan WhatsApp Papan Pengumuman & Laporan Mutabaah ke nomor orang tua siswa."
      />
    </div>
  );
};
