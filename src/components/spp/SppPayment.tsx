import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { SppInvoice } from '../../types';
import {
  CreditCard,
  QrCode,
  Building2,
  CheckCircle2,
  Download,
  Wallet,
  ShieldCheck,
  X,
  FileCheck,
  Plus,
  Pencil,
  Trash2,
  Receipt,
  CheckSquare,
  Square,
  AlertTriangle,
  Banknote,
  Calendar,
  FileText,
  FileSpreadsheet,
  UserPlus,
  Upload,
  Eye,
  Paperclip,
  FileImage,
  File as FileIcon
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { exportSppReceiptPDF } from '../../services/pdfService';
import { exportSppInvoicesToExcel } from '../../utils/excelHelper';
import { compressImageFile } from '../../utils/imageCompressor';

const MAX_PROOF_FILE_BYTES = 4 * 1024 * 1024; // 4 MB aman untuk penyimpanan lokal & sinkronisasi

const readPaymentProofFile = async (
  file: File
): Promise<{ url: string; fileName: string; fileType: string }> => {
  if (file.size > MAX_PROOF_FILE_BYTES && !file.type.startsWith('image/')) {
    throw new Error('Ukuran file maksimal 4 MB agar dapat tersimpan dengan aman.');
  }

  const readRawDataUrl = (): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (typeof ev.target?.result === 'string') {
          resolve(ev.target.result);
        } else {
          reject(new Error('Gagal membaca isi file.'));
        }
      };
      reader.onerror = () => reject(new Error('Gagal membaca file bukti pembayaran.'));
      reader.readAsDataURL(file);
    });

  if (file.type.startsWith('image/')) {
    try {
      const compressed = await compressImageFile(file, {
        maxSize: 1200,
        quality: 0.82,
        mimeType: 'image/jpeg'
      });
      return {
        url: compressed,
        fileName: file.name,
        fileType: file.type || 'image/jpeg'
      };
    } catch {
      if (file.size > MAX_PROOF_FILE_BYTES) {
        throw new Error('Ukuran file gambar terlalu besar (maksimal 4 MB).');
      }
      const raw = await readRawDataUrl();
      return {
        url: raw,
        fileName: file.name,
        fileType: file.type || 'image/jpeg'
      };
    }
  }

  const raw = await readRawDataUrl();
  return {
    url: raw,
    fileName: file.name,
    fileType: file.type || 'application/octet-stream'
  };
};

const getProofExtensionBadge = (inv: Pick<SppInvoice, 'paymentProofName' | 'paymentProofType' | 'paymentProofUrl'>) => {
  const name = (inv.paymentProofName || '').toLowerCase();
  const type = (inv.paymentProofType || '').toLowerCase();
  const url = (inv.paymentProofUrl || '').toLowerCase();
  if (type.includes('pdf') || name.endsWith('.pdf') || url.startsWith('data:application/pdf')) {
    return 'PDF';
  }
  if (
    type.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|gif|bmp|heic)$/i.test(name) ||
    url.startsWith('data:image/')
  ) {
    return 'GAMBAR';
  }
  const ext = name.includes('.') ? name.split('.').pop()?.toUpperCase() : '';
  return ext && ext.length <= 5 ? ext : 'FILE';
};

const isProofImage = (type?: string, url?: string, name?: string) => {
  const t = (type || '').toLowerCase();
  const u = (url || '').toLowerCase();
  const n = (name || '').toLowerCase();
  return (
    t.startsWith('image/') ||
    u.startsWith('data:image/') ||
    /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(n)
  );
};

const isProofPdf = (type?: string, url?: string, name?: string) => {
  const t = (type || '').toLowerCase();
  const u = (url || '').toLowerCase();
  const n = (name || '').toLowerCase();
  return t.includes('pdf') || u.startsWith('data:application/pdf') || n.endsWith('.pdf');
};

const triggerProofDownload = (url: string, fileName: string) => {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName || 'bukti_pembayaran';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

const SPP_NOMINAL_PRESETS = [
  { value: 100000, label: 'Rp 100.000', desc: 'Reguler / Penuh' },
  { value: 75000, label: 'Rp 75.000', desc: 'Keringanan I' },
  { value: 50000, label: 'Rp 50.000', desc: 'Keringanan II / Subsidi' }
];

const PAYMENT_METHODS: NonNullable<SppInvoice['paymentMethod']>[] = [
  'Tunai / Kas Sekolah',
  'QRIS',
  'Transfer BSI',
  'Transfer BCA',
  'Transfer Mandiri',
  'GoPay / e-Wallet'
];

const MONTHS_ID = [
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

const getCurrentMonthYear = () => {
  const now = new Date();
  return `${MONTHS_ID[now.getMonth()]} ${now.getFullYear()}`;
};

const getDefaultDueDate = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}-10`;
};

const isInvoiceSpp = (inv: Pick<SppInvoice, 'paymentGroup' | 'category'>) =>
  inv.paymentGroup === 'spp' ||
  (!inv.paymentGroup && inv.category.toLowerCase().includes('spp'));

export const SppPayment: React.FC = () => {
  const {
    sppInvoices,
    students,
    currentUser,
    schoolProfile,
    addSppInvoice,
    updateSppInvoice,
    deleteSppInvoice,
    deleteSppInvoicesBatch,
    paySppInvoice,
    uploadSppPaymentProof,
    removeSppPaymentProof,
    verifySppInvoice
  } = useApp();

  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterType, setFilterType] = useState<'all' | 'spp' | 'kegiatan'>('all');
  const [filterStudentId, setFilterStudentId] = useState<string>('all');

  const [selectedInvoice, setSelectedInvoice] = useState<SppInvoice | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<SppInvoice['paymentMethod']>('QRIS');
  const [payTransactionRef, setPayTransactionRef] = useState<string>('');
  const [payProofDraft, setPayProofDraft] = useState<{
    url: string;
    fileName: string;
    fileType: string;
  } | null>(null);
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);

  // Selection for batch delete
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Feedback banner
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Add / Edit Form Modal State
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<SppInvoice | null>(null);
  const [formGroup, setFormGroup] = useState<'spp' | 'kegiatan'>('spp');
  const [formStudentId, setFormStudentId] = useState<string>('');
  const [isManualStudent, setIsManualStudent] = useState<boolean>(false);
  const [manualStudentName, setManualStudentName] = useState<string>('');
  const [manualStudentClass, setManualStudentClass] = useState<string>('TK A-1');
  const [manualStudentNisn, setManualStudentNisn] = useState<string>('');
  const [formMonthYear, setFormMonthYear] = useState<string>(getCurrentMonthYear());

  // SPP nominal preset state
  const [sppNominalMode, setSppNominalMode] = useState<'100000' | '75000' | '50000' | 'custom'>('100000');
  const [formCustomAmount, setFormCustomAmount] = useState<string>('100000');

  // Kegiatan manual category input state
  const [formKegiatanName, setFormKegiatanName] = useState<string>('');
  const [formDescription, setFormDescription] = useState<string>('');

  // Status & payment fields
  const [formStatus, setFormStatus] = useState<SppInvoice['status']>('BELUM DIBAYAR');
  const [formDueDate, setFormDueDate] = useState<string>(getDefaultDueDate());
  const [formPaidDate, setFormPaidDate] = useState<string>('');
  const [formManualId, setFormManualId] = useState<string>('');
  const [formPaymentMethod, setFormPaymentMethod] = useState<NonNullable<SppInvoice['paymentMethod']>>(
    'Tunai / Kas Sekolah'
  );
  const [formTransactionRef, setFormTransactionRef] = useState<string>('');
  const [formProofDraft, setFormProofDraft] = useState<{
    url: string;
    fileName: string;
    fileType: string;
    uploadedAt?: string;
  } | null>(null);
  const [formError, setFormError] = useState<string>('');

  // Dedicated Import Bukti Pembayaran Modal
  const [isProofImportModalOpen, setIsProofImportModalOpen] = useState(false);
  const [proofTargetInvoiceId, setProofTargetInvoiceId] = useState<string>('');
  const [proofImportDraft, setProofImportDraft] = useState<{
    url: string;
    fileName: string;
    fileType: string;
  } | null>(null);
  const [proofImportMethod, setProofImportMethod] = useState<NonNullable<SppInvoice['paymentMethod']>>(
    'Transfer BSI'
  );
  const [proofImportStatus, setProofImportStatus] = useState<SppInvoice['status']>(
    'MENUNGGU VERIFIKASI'
  );
  const [proofImportRef, setProofImportRef] = useState<string>('');
  const [proofImportError, setProofImportError] = useState<string>('');
  const [isReadingProof, setIsReadingProof] = useState<boolean>(false);

  // Preview Bukti Pembayaran Modal
  const [previewProofInvoice, setPreviewProofInvoice] = useState<SppInvoice | null>(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<
    | { mode: 'single'; invoice: SppInvoice }
    | { mode: 'batch'; ids: string[] }
    | null
  >(null);

  const isParent = currentUser.role === 'ortu';
  const canManageSpp = !isParent;

  const myStudent =
    isParent && currentUser.relatedStudentId
      ? students.find((s) => s.id === currentUser.relatedStudentId) || students[0]
      : null;

  const userInvoices = useMemo(
    () =>
      isParent && myStudent
        ? sppInvoices.filter((inv) => inv.studentId === myStudent.id)
        : sppInvoices,
    [isParent, myStudent, sppInvoices]
  );

  const filteredInvoices = useMemo(() => {
    return userInvoices.filter((inv) => {
      if (filterStatus !== 'all' && inv.status !== filterStatus) return false;
      if (filterType === 'spp' && !isInvoiceSpp(inv)) return false;
      if (filterType === 'kegiatan' && isInvoiceSpp(inv)) return false;
      if (filterStudentId !== 'all' && inv.studentId !== filterStudentId) return false;
      return true;
    });
  }, [userInvoices, filterStatus, filterType, filterStudentId]);

  const stats = useMemo(() => {
    const totalLunas = userInvoices
      .filter((i) => i.status === 'LUNAS')
      .reduce((acc, i) => acc + i.amount, 0);
    const totalBelumBayar = userInvoices
      .filter((i) => i.status !== 'LUNAS')
      .reduce((acc, i) => acc + i.amount, 0);
    const sppCount = userInvoices.filter((i) => isInvoiceSpp(i)).length;
    const kegiatanCount = userInvoices.filter((i) => !isInvoiceSpp(i)).length;
    return { totalLunas, totalBelumBayar, sppCount, kegiatanCount };
  }, [userInvoices]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  };

  const handleOpenPay = (inv: SppInvoice) => {
    setSelectedInvoice(inv);
    setPaymentMethod(inv.paymentMethod || 'QRIS');
    setPayTransactionRef(inv.transactionRef || '');
    setPayProofDraft(
      inv.paymentProofUrl
        ? {
            url: inv.paymentProofUrl,
            fileName: inv.paymentProofName || `Bukti_${inv.id}`,
            fileType: inv.paymentProofType || 'application/octet-stream'
          }
        : null
    );
    setIsPayModalOpen(true);
  };

  const handleConfirmPayment = () => {
    if (!selectedInvoice) return;
    paySppInvoice(
      selectedInvoice.id,
      paymentMethod,
      payTransactionRef.trim() || undefined,
      payProofDraft || undefined
    );
    confetti({
      particleCount: 70,
      spread: 80,
      origin: { y: 0.6 }
    });
    showToast(`Pembayaran ${selectedInvoice.category} untuk ${selectedInvoice.studentName} berhasil dicatat.`);
    setTimeout(() => {
      setIsPayModalOpen(false);
    }, 500);
  };

  const openProofImportModal = (invoice?: SppInvoice) => {
    const defaultTarget =
      invoice ||
      userInvoices.find((i) => i.status !== 'LUNAS') ||
      userInvoices[0] ||
      null;
    setProofTargetInvoiceId(defaultTarget?.id || '');
    setProofImportDraft(
      invoice?.paymentProofUrl
        ? {
            url: invoice.paymentProofUrl,
            fileName: invoice.paymentProofName || `Bukti_${invoice.id}`,
            fileType: invoice.paymentProofType || 'application/octet-stream'
          }
        : null
    );
    setProofImportMethod(defaultTarget?.paymentMethod || 'Transfer BSI');
    setProofImportStatus(
      isParent
        ? 'MENUNGGU VERIFIKASI'
        : defaultTarget?.status === 'LUNAS'
        ? 'LUNAS'
        : 'LUNAS'
    );
    setProofImportRef(defaultTarget?.transactionRef || '');
    setProofImportError('');
    setIsProofImportModalOpen(true);
  };

  const handleProofFileSelected = async (
    file: File | undefined,
    target: 'importModal' | 'formModal' | 'payModal'
  ) => {
    if (!file) return;
    setIsReadingProof(true);
    setProofImportError('');
    setFormError('');
    try {
      const processed = await readPaymentProofFile(file);
      if (target === 'importModal') {
        setProofImportDraft(processed);
      } else if (target === 'formModal') {
        setFormProofDraft({
          ...processed,
          uploadedAt: new Date().toLocaleString('id-ID')
        });
      } else {
        setPayProofDraft(processed);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal memproses file bukti pembayaran.';
      if (target === 'importModal') {
        setProofImportError(message);
      } else if (target === 'formModal') {
        setFormError(message);
      } else {
        showToast(message, 'error');
      }
    } finally {
      setIsReadingProof(false);
    }
  };

  const handleSaveImportedProof = () => {
    setProofImportError('');
    if (!proofTargetInvoiceId) {
      setProofImportError('Silakan pilih data tagihan / pembayaran terlebih dahulu.');
      return;
    }
    if (!proofImportDraft) {
      setProofImportError('Silakan pilih atau import file bukti pembayaran (PDF, JPEG, atau file lain).');
      return;
    }
    uploadSppPaymentProof(proofTargetInvoiceId, {
      url: proofImportDraft.url,
      fileName: proofImportDraft.fileName,
      fileType: proofImportDraft.fileType,
      paymentMethod: proofImportMethod,
      markAsStatus: isParent ? 'MENUNGGU VERIFIKASI' : proofImportStatus,
      transactionRef: proofImportRef.trim() || undefined
    });
    const targetInv = userInvoices.find((i) => i.id === proofTargetInvoiceId);
    showToast(
      `Bukti pembayaran "${proofImportDraft.fileName}" berhasil diimport${
        targetInv ? ` untuk ${targetInv.studentName}` : ''
      }.`
    );
    setIsProofImportModalOpen(false);
  };

  const handleExportExcel = () => {
    if (filteredInvoices.length === 0) {
      showToast('Tidak ada data pembayaran untuk diexport ke Excel.', 'error');
      return;
    }
    const statusLabel = filterStatus === 'all' ? 'Semua Status' : filterStatus;
    const typeLabel =
      filterType === 'all'
        ? 'Semua Jenis'
        : filterType === 'spp'
        ? 'SPP Bulanan'
        : 'Kegiatan Lainnya';
    exportSppInvoicesToExcel({
      invoices: filteredInvoices,
      students,
      schoolName: schoolProfile?.name || 'TK Islam Al Mishbah',
      filterLabel: `${typeLabel} (${statusLabel})`
    });
    showToast(`File Excel berhasil diunduh (${filteredInvoices.length} data pembayaran).`);
  };

  const handleDownloadReceipt = (inv: SppInvoice) => {
    const student =
      students.find((s) => s.id === inv.studentId) ||
      ({
        id: inv.studentId,
        nisn: inv.studentId,
        name: inv.studentName,
        nickName: inv.studentName.split(' ')[0] || inv.studentName,
        gender: 'L',
        className: inv.className,
        parentName: 'Wali Santri',
        parentPhone: '-',
        address: '-',
        photoUrl: '',
        birthDate: '-',
        barcode: inv.studentId,
        halaqohGroup: '-'
      } as (typeof students)[number]);
    void exportSppReceiptPDF(inv, student, schoolProfile);
  };

  const openAddModal = (group: 'spp' | 'kegiatan') => {
    setEditingInvoice(null);
    setFormGroup(group);
    setFormStudentId(students[0]?.id || '');
    setIsManualStudent(students.length === 0);
    setManualStudentName('');
    setManualStudentClass('TK A-1');
    setManualStudentNisn('');
    setFormMonthYear(getCurrentMonthYear());
    setFormPaidDate(new Date().toLocaleString('id-ID'));
    setFormManualId('');
    setFormProofDraft(null);
    setFormError('');

    if (group === 'spp') {
      setSppNominalMode('100000');
      setFormCustomAmount('100000');
      setFormDescription('');
      setFormStatus('BELUM DIBAYAR');
      setFormDueDate(getDefaultDueDate());
      setFormPaymentMethod('Tunai / Kas Sekolah');
      setFormTransactionRef('');
    } else {
      setFormKegiatanName('');
      setFormCustomAmount('50000');
      setFormDescription('');
      setFormStatus('LUNAS');
      setFormDueDate(getDefaultDueDate());
      setFormPaymentMethod('Tunai / Kas Sekolah');
      setFormTransactionRef('');
    }
    setIsFormModalOpen(true);
  };

  const openEditModal = (inv: SppInvoice) => {
    const sppMode = isInvoiceSpp(inv);
    const matchedStudent = students.find((s) => s.id === inv.studentId);
    setEditingInvoice(inv);
    setFormGroup(sppMode ? 'spp' : 'kegiatan');
    setFormStudentId(matchedStudent ? inv.studentId : students[0]?.id || '');
    setIsManualStudent(!matchedStudent);
    setManualStudentName(matchedStudent ? '' : inv.studentName);
    setManualStudentClass(matchedStudent ? 'TK A-1' : inv.className);
    setManualStudentNisn(matchedStudent ? '' : inv.studentId);
    setFormMonthYear(inv.monthYear);
    setFormDescription(inv.description || '');
    setFormStatus(inv.status);
    setFormDueDate(inv.dueDate || getDefaultDueDate());
    setFormPaidDate(inv.paidDate || new Date().toLocaleString('id-ID'));
    setFormManualId(inv.id);
    setFormPaymentMethod(inv.paymentMethod || 'Tunai / Kas Sekolah');
    setFormTransactionRef(inv.transactionRef || '');
    setFormProofDraft(
      inv.paymentProofUrl
        ? {
            url: inv.paymentProofUrl,
            fileName: inv.paymentProofName || `Bukti_${inv.id}`,
            fileType: inv.paymentProofType || 'application/octet-stream',
            uploadedAt: inv.paymentProofUploadedAt
          }
        : null
    );
    setFormError('');

    if (sppMode) {
      if (inv.amount === 100000) {
        setSppNominalMode('100000');
        setFormCustomAmount('100000');
      } else if (inv.amount === 75000) {
        setSppNominalMode('75000');
        setFormCustomAmount('75000');
      } else if (inv.amount === 50000) {
        setSppNominalMode('50000');
        setFormCustomAmount('50000');
      } else {
        setSppNominalMode('custom');
        setFormCustomAmount(String(inv.amount));
      }
    } else {
      setFormKegiatanName(inv.category);
      setFormCustomAmount(String(inv.amount));
    }
    setIsFormModalOpen(true);
  };

  const handleSaveForm = (downloadAfterSave = false) => {
    setFormError('');
    let resolvedStudentId = '';
    let resolvedStudentName = '';
    let resolvedClassName = '';

    if (isManualStudent) {
      const cleanName = manualStudentName.trim();
      const cleanClass = manualStudentClass.trim() || 'TK A-1';
      if (!cleanName) {
        setFormError('Silakan masukkan Nama Santri secara manual.');
        return;
      }
      resolvedStudentId =
        manualStudentNisn.trim() ||
        (editingInvoice && editingInvoice.studentName === cleanName
          ? editingInvoice.studentId
          : `MANUAL-${Date.now().toString().slice(-5)}`);
      resolvedStudentName = cleanName;
      resolvedClassName = cleanClass;
    } else {
      const student = students.find((s) => s.id === formStudentId);
      if (!student) {
        setFormError('Silakan pilih santri terlebih dahulu.');
        return;
      }
      resolvedStudentId = student.id;
      resolvedStudentName = student.name;
      resolvedClassName = student.className;
    }

    const numericAmount =
      formGroup === 'spp' && sppNominalMode !== 'custom'
        ? Number(sppNominalMode)
        : Number(formCustomAmount.replace(/[^0-9]/g, ''));

    if (!numericAmount || Number.isNaN(numericAmount) || numericAmount <= 0) {
      setFormError('Masukkan nominal pembayaran yang valid (lebih dari Rp 0).');
      return;
    }

    const trimmedMonth = formMonthYear.trim();
    if (!trimmedMonth) {
      setFormError('Periode / waktu pembayaran wajib diisi.');
      return;
    }

    let finalCategory = 'SPP Bulanan';
    if (formGroup === 'kegiatan') {
      finalCategory = formKegiatanName.trim();
      if (!finalCategory) {
        setFormError('Silakan ketik nama pembayaran kegiatan terlebih dahulu.');
        return;
      }
    }

    const payload: Omit<SppInvoice, 'id'> & { id?: string } = {
      id: formManualId.trim() || undefined,
      studentId: resolvedStudentId,
      studentName: resolvedStudentName,
      className: resolvedClassName,
      monthYear: trimmedMonth,
      amount: numericAmount,
      category: finalCategory,
      paymentGroup: formGroup,
      description: formDescription.trim() || undefined,
      status: formStatus,
      dueDate: formDueDate || getDefaultDueDate(),
      paymentMethod: formStatus === 'LUNAS' ? formPaymentMethod : undefined,
      paidDate:
        formStatus === 'LUNAS'
          ? formPaidDate.trim() || editingInvoice?.paidDate || new Date().toLocaleString('id-ID')
          : undefined,
      paymentProofUrl: formProofDraft?.url,
      paymentProofName: formProofDraft?.fileName,
      paymentProofType: formProofDraft?.fileType,
      paymentProofUploadedAt: formProofDraft
        ? formProofDraft.uploadedAt || new Date().toLocaleString('id-ID')
        : undefined,
      transactionRef:
        formStatus === 'LUNAS'
          ? formTransactionRef.trim() ||
            editingInvoice?.transactionRef ||
            `${formGroup === 'kegiatan' ? 'KWT' : 'PAY'}-${Date.now().toString().slice(-6)}`
          : undefined
    };

    if (editingInvoice) {
      const updated: SppInvoice = {
        ...editingInvoice,
        ...payload,
        id: editingInvoice.id
      };
      updateSppInvoice(updated);
      showToast(`Data ${finalCategory} untuk ${resolvedStudentName} berhasil diperbarui.`);
      setIsFormModalOpen(false);
      if (downloadAfterSave) {
        handleDownloadReceipt(updated);
      }
    } else {
      const created = addSppInvoice(payload);
      showToast(
        `${formGroup === 'kegiatan' ? 'Kuitansi kegiatan' : 'Data SPP'} untuk ${resolvedStudentName} berhasil disimpan.`
      );
      setIsFormModalOpen(false);
      if (downloadAfterSave && created) {
        handleDownloadReceipt(created);
      }
    }
  };

  // Multi-select handlers
  const visibleIds = filteredInvoices.map((inv) => inv.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.mode === 'single') {
      deleteSppInvoice(deleteTarget.invoice.id);
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.invoice.id));
      showToast(`Data ${deleteTarget.invoice.category} (${deleteTarget.invoice.studentName}) dihapus.`);
    } else {
      deleteSppInvoicesBatch(deleteTarget.ids);
      setSelectedIds([]);
      showToast(`${deleteTarget.ids.length} data pembayaran berhasil dihapus.`);
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-gradient-to-r from-emerald-600 via-emerald-600 to-teal-600 rounded-3xl p-6 text-white shadow-lg border border-emerald-400/40 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 bg-white/15 rounded-lg text-amber-200">
              <CreditCard className="w-5 h-5" />
            </span>
            <span className="text-xs uppercase font-bold tracking-wider text-amber-200">
              Layanan Keuangan & Kuitansi Digital Sekolah
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold">
            SPP Bulanan & Kuitansi Pembayaran Kegiatan
          </h2>
          <p className="text-xs sm:text-sm text-emerald-50 max-w-2xl mt-1">
            Kelola tagihan SPP bulanan (Rp 100.000, Rp 75.000, Rp 50.000, atau nominal khusus) serta penerbitan kuitansi resmi pembayaran kegiatan sekolah lainnya.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto lg:justify-end">
          {canManageSpp && (
            <>
              <button
                type="button"
                onClick={() => openAddModal('spp')}
                className="px-4 py-2.5 bg-amber-300 hover:bg-amber-200 text-emerald-950 font-extrabold text-xs rounded-2xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Input Manual SPP
              </button>
              <button
                type="button"
                onClick={() => openAddModal('kegiatan')}
                className="px-4 py-2.5 bg-white text-emerald-900 hover:bg-emerald-50 font-extrabold text-xs rounded-2xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-4 h-4 text-emerald-700" /> Buat Kuitansi Kegiatan
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => openProofImportModal()}
            className="px-4 py-2.5 bg-sky-500 hover:bg-sky-400 text-white font-extrabold text-xs rounded-2xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4" /> Import Bukti Pembayaran
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-4 py-2.5 bg-white/20 hover:bg-white/30 text-white border border-white/40 font-extrabold text-xs rounded-2xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-amber-200" /> Export Excel (.xlsx)
          </button>
          <div className="bg-white/15 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/30 text-xs">
            <span className="text-emerald-50 block font-medium text-[10px]">BSI Virtual Account:</span>
            <span className="font-mono font-bold text-amber-200 text-xs">451-8899-TKALMISHBAH</span>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center justify-between border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="p-1 hover:opacity-70 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">Total Lunas</div>
          <div className="text-lg font-black text-emerald-700 mt-0.5">
            Rp {stats.totalLunas.toLocaleString('id-ID')}
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">Menunggu / Belum Bayar</div>
          <div className="text-lg font-black text-rose-600 mt-0.5">
            Rp {stats.totalBelumBayar.toLocaleString('id-ID')}
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">Data SPP Bulanan</div>
          <div className="text-lg font-black text-slate-800 mt-0.5">{stats.sppCount} Transaksi</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500">Pembayaran Kegiatan</div>
          <div className="text-lg font-black text-amber-700 mt-0.5">{stats.kegiatanCount} Transaksi</div>
        </div>
      </div>

      {/* Filter and list */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-xs border border-slate-200 space-y-5">
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-3 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            {/* Status tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl">
              <button
                onClick={() => setFilterStatus('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filterStatus === 'all'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua ({userInvoices.length})
              </button>
              <button
                onClick={() => setFilterStatus('BELUM DIBAYAR')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filterStatus === 'BELUM DIBAYAR'
                    ? 'bg-white text-rose-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Belum Bayar
              </button>
              <button
                onClick={() => setFilterStatus('LUNAS')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filterStatus === 'LUNAS'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Lunas
              </button>
            </div>

            {/* Category group tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl">
              <button
                onClick={() => setFilterType('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filterType === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua Jenis
              </button>
              <button
                onClick={() => setFilterType('spp')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filterType === 'spp'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                SPP Bulanan
              </button>
              <button
                onClick={() => setFilterType('kegiatan')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filterType === 'kegiatan'
                    ? 'bg-white text-amber-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Kegiatan Lainnya
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto justify-between xl:justify-end">
            {!isParent && (
              <select
                value={filterStudentId}
                onChange={(e) => setFilterStudentId(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="all">Semua Santri ({students.length})</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.className})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              title="Download Laporan SPP & Kegiatan Format Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              Export Excel
            </button>

            {canManageSpp && filteredInvoices.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSelectAllVisible}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  {allVisibleSelected ? (
                    <CheckSquare className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  {allVisibleSelected ? 'Batal Pilih' : 'Pilih Semua'}
                </button>

                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ mode: 'batch', ids: selectedIds })}
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus Terpilih ({selectedIds.length})
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Empty state */}
        {filteredInvoices.length === 0 ? (
          <div className="py-12 text-center space-y-3 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
            <Receipt className="w-10 h-10 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-slate-700">
              Belum ada data pembayaran pada filter ini
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Tambahkan tagihan SPP Bulanan atau buat Kuitansi Pembayaran Kegiatan Lainnya menggunakan tombol di atas.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredInvoices.map((inv) => {
              const student = students.find((s) => s.id === inv.studentId);
              const isPaid = inv.status === 'LUNAS';
              const isSpp = isInvoiceSpp(inv);
              const isChecked = selectedIds.includes(inv.id);

              return (
                <div
                  key={inv.id}
                  className={`p-5 rounded-3xl border transition-all flex flex-col justify-between ${
                    isChecked
                      ? 'ring-2 ring-emerald-500 border-emerald-400 bg-emerald-50/30'
                      : isPaid
                      ? 'bg-gradient-to-br from-emerald-50/40 via-white to-white border-emerald-200'
                      : 'bg-white border-slate-200 shadow-xs hover:border-amber-400'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2">
                        {canManageSpp && (
                          <button
                            type="button"
                            onClick={() => toggleSelectId(inv.id)}
                            className="text-slate-400 hover:text-emerald-700 cursor-pointer"
                            title="Pilih item ini"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-emerald-700" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        )}
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            isSpp
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isSpp ? 'SPP BULANAN' : 'KEGIATAN'}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">{inv.id}</span>
                      </div>

                      <span
                        className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${
                          isPaid
                            ? 'bg-emerald-100 text-emerald-800'
                            : inv.status === 'MENUNGGU VERIFIKASI'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </div>

                    <h4 className="text-base font-extrabold text-slate-900 leading-tight">
                      {inv.category}
                    </h4>
                    <div className="text-xs text-emerald-700 font-semibold mt-0.5">
                      Periode: {inv.monthYear}
                    </div>
                    {inv.description && (
                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                        Ket: {inv.description}
                      </p>
                    )}

                    {/* Student info */}
                    <div className="mt-3 p-3 bg-slate-50 rounded-2xl flex items-center gap-3">
                      <img
                        src={
                          student?.photoUrl ||
                          `https://ui-avatars.com/api/?name=${encodeURIComponent(
                            inv.studentName
                          )}&background=059669&color=fff`
                        }
                        alt=""
                        className="w-10 h-10 rounded-xl object-cover border border-slate-200"
                      />
                      <div className="min-w-0 flex-1 text-xs">
                        <div className="font-bold text-slate-800 truncate">{inv.studentName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {inv.className} • No. Induk: {student?.nisn || inv.studentId}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-baseline justify-between">
                      <span className="text-xs text-slate-400">Total Nominal:</span>
                      <span className="text-lg font-black text-slate-900">
                        Rp {inv.amount.toLocaleString('id-ID')}
                      </span>
                    </div>

                    {isPaid ? (
                      <div className="mt-2 text-[10px] text-emerald-700 bg-emerald-50 p-2 rounded-xl space-y-0.5">
                        <div>Dibayar via: {inv.paymentMethod || 'Tunai / Kas Sekolah'}</div>
                        <div>Tgl: {inv.paidDate}</div>
                      </div>
                    ) : (
                      <div className="mt-2 text-[10px] text-rose-600 font-medium">
                        Jatuh tempo: {inv.dueDate}
                      </div>
                    )}

                    {/* Lampiran Bukti Pembayaran badge */}
                    {inv.paymentProofUrl && (
                      <div className="mt-2 p-2 bg-sky-50 border border-sky-200 rounded-xl flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-1.5 py-0.5 bg-sky-600 text-white text-[9px] font-black rounded shrink-0">
                            {getProofExtensionBadge(inv)}
                          </span>
                          <span className="text-[11px] font-semibold text-sky-950 truncate">
                            {inv.paymentProofName || 'Bukti Pembayaran'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewProofInvoice(inv)}
                          className="text-[10px] font-extrabold text-sky-700 hover:text-sky-900 flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Lihat
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                    <div className="flex items-center gap-2">
                      {isPaid ? (
                        <button
                          onClick={() => handleDownloadReceipt(inv)}
                          className="flex-1 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> Unduh Kuitansi PDF
                        </button>
                      ) : canManageSpp ? (
                        <>
                          <button
                            onClick={() => handleOpenPay(inv)}
                            className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Wallet className="w-3.5 h-3.5" /> Bayar
                          </button>
                          <button
                            onClick={() => {
                              verifySppInvoice(inv.id);
                              showToast(`Pembayaran ${inv.studentName} ditandai LUNAS.`);
                            }}
                            className="px-2.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold rounded-xl cursor-pointer"
                            title="Tandai Lunas"
                          >
                            <FileCheck className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDownloadReceipt(inv)}
                            className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
                            title="Unduh Slip / Kuitansi PDF"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => openProofImportModal(inv)}
                            className="flex-1 py-2 px-3 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" /> Import Bukti
                          </button>
                          <button
                            onClick={() => handleDownloadReceipt(inv)}
                            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 cursor-pointer"
                            title="Unduh Rincian PDF"
                          >
                            <Download className="w-3.5 h-3.5" /> PDF
                          </button>
                        </>
                      )}
                    </div>

                    {canManageSpp && (
                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => openProofImportModal(inv)}
                          className="px-2.5 py-1.5 text-[11px] font-bold text-sky-700 hover:text-sky-900 hover:bg-sky-50 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {inv.paymentProofUrl ? 'Ganti Bukti' : 'Import Bukti'}
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(inv)}
                            className="px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:text-emerald-800 hover:bg-emerald-50 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ mode: 'single', invoice: inv })}
                            className="px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Hapus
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

      {/* ADD / EDIT SPP & KEGIATAN MODAL */}
      {isFormModalOpen && canManageSpp && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden my-8">
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-base flex items-center gap-2">
                  {formGroup === 'spp' ? (
                    <Banknote className="w-5 h-5 text-amber-300" />
                  ) : (
                    <Receipt className="w-5 h-5 text-amber-300" />
                  )}
                  {editingInvoice
                    ? 'Edit Data Pembayaran'
                    : formGroup === 'spp'
                    ? 'Tambah Data SPP Bulanan'
                    : 'Buat Kuitansi Pembayaran Kegiatan'}
                </h3>
                <p className="text-xs text-emerald-100 mt-0.5">
                  Pilih kategori SPP Bulanan (100rb / 75rb / 50rb / lainnya) atau Pembayaran Kegiatan Lainnya.
                </p>
              </div>
              <button
                onClick={() => setIsFormModalOpen(false)}
                className="p-1 text-emerald-200 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4 text-xs max-h-[78vh] overflow-y-auto">
              {/* Type Switcher */}
              <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1.5 rounded-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setFormGroup('spp');
                    if (!editingInvoice) {
                      setSppNominalMode('100000');
                      setFormCustomAmount('100000');
                    }
                  }}
                  className={`py-2 px-3 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                    formGroup === 'spp'
                      ? 'bg-white text-emerald-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  SPP Bulanan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormGroup('kegiatan');
                    if (!editingInvoice) {
                      setFormStatus('LUNAS');
                      setFormPaymentMethod('Tunai / Kas Sekolah');
                    }
                  }}
                  className={`py-2 px-3 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                    formGroup === 'kegiatan'
                      ? 'bg-white text-amber-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pembayaran Kegiatan Lainnya
                </button>
              </div>

              {/* Student & Period */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-700">Data Santri / Siswa</label>
                  <button
                    type="button"
                    onClick={() => setIsManualStudent((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 border transition-all cursor-pointer ${
                      isManualStudent
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {isManualStudent ? 'Pilih dari Daftar Santri' : 'Input Nama Santri Manual'}
                  </button>
                </div>

                {!isManualStudent ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Pilih Santri Terdaftar
                      </label>
                      <select
                        value={formStudentId}
                        onChange={(e) => setFormStudentId(e.target.value)}
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        {students.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.className})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-600 mb-1 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                        {formGroup === 'spp' ? 'Periode Bulan / Tahun' : 'Periode / Tanggal Kegiatan'}
                      </label>
                      <input
                        type="text"
                        value={formMonthYear}
                        onChange={(e) => setFormMonthYear(e.target.value)}
                        placeholder="Contoh: November 2026"
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 bg-amber-50/50 border border-amber-200 rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-amber-950 mb-1">
                        Nama Santri (Input Manual)
                      </label>
                      <input
                        type="text"
                        value={manualStudentName}
                        onChange={(e) => setManualStudentName(e.target.value)}
                        placeholder="Contoh: Ahmad Fauzan"
                        className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-amber-950 mb-1">Kelas / Rombel</label>
                      <input
                        type="text"
                        value={manualStudentClass}
                        onChange={(e) => setManualStudentClass(e.target.value)}
                        placeholder="Contoh: TK A-1 / TK B-2"
                        className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-amber-900 mb-1">
                        Nomor Induk (Opsional)
                      </label>
                      <input
                        type="text"
                        value={manualStudentNisn}
                        onChange={(e) => setManualStudentNisn(e.target.value)}
                        placeholder="Opsional"
                        className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-amber-900 mb-1 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-amber-700" />
                        {formGroup === 'spp' ? 'Periode Bulan / Tahun' : 'Periode / Tanggal Kegiatan'}
                      </label>
                      <input
                        type="text"
                        value={formMonthYear}
                        onChange={(e) => setFormMonthYear(e.target.value)}
                        placeholder="Contoh: November 2026"
                        className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* SPP OPTIONS vs KEGIATAN OPTIONS */}
              {formGroup === 'spp' ? (
                <div className="space-y-2.5">
                  <label className="block font-bold text-slate-700">
                    Pilihan Nominal SPP Bulanan (atau Input Manual):
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {SPP_NOMINAL_PRESETS.map((preset) => {
                      const active = sppNominalMode === String(preset.value);
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          onClick={() => {
                            setSppNominalMode(String(preset.value) as '100000' | '75000' | '50000');
                            setFormCustomAmount(String(preset.value));
                          }}
                          className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                            active
                              ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="text-sm font-black text-slate-900">{preset.label}</div>
                          <div className="text-[11px] text-slate-500">{preset.desc}</div>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => {
                        setSppNominalMode('custom');
                        if (['100000', '75000', '50000'].includes(formCustomAmount)) {
                          setFormCustomAmount('');
                        }
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        sppNominalMode === 'custom'
                          ? 'border-amber-500 bg-amber-50 ring-2 ring-amber-400/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-sm font-black text-slate-900">... (Nominal Lainnya)</div>
                      <div className="text-[11px] text-slate-500">Input nominal SPP manual</div>
                    </button>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block font-bold text-slate-700">
                        Input Nominal Manual (Rp):
                      </label>
                      {formCustomAmount && Number(formCustomAmount) > 0 && (
                        <span className="text-[11px] font-extrabold text-emerald-700">
                          Rp {Number(formCustomAmount).toLocaleString('id-ID')}
                        </span>
                      )}
                    </div>
                    <input
                      type="number"
                      min={1000}
                      step={5000}
                      value={formCustomAmount}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormCustomAmount(val);
                        if (val === '100000' || val === '75000' || val === '50000') {
                          setSppNominalMode(val);
                        } else {
                          setSppNominalMode('custom');
                        }
                      }}
                      placeholder="Ketik nominal manual, misal: 125000"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-black text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Nama / Jenis Pembayaran Kegiatan (Ketik Manual):
                    </label>
                    <input
                      type="text"
                      value={formKegiatanName}
                      onChange={(e) => setFormKegiatanName(e.target.value)}
                      placeholder="Contoh: Uang Kegiatan Outing / Manasik Haji Cilik / Seragam / Buku"
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-bold text-slate-700">
                        Nominal Pembayaran (Rp):
                      </label>
                      {formCustomAmount && Number(formCustomAmount) > 0 && (
                        <span className="text-[11px] font-extrabold text-emerald-700">
                          Rp {Number(formCustomAmount).toLocaleString('id-ID')}
                        </span>
                      )}
                    </div>
                    <input
                      type="number"
                      min={1000}
                      step={5000}
                      value={formCustomAmount}
                      onChange={(e) => setFormCustomAmount(e.target.value)}
                      placeholder="Contoh: 150000"
                      className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-black text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              )}

              {/* Description / Keterangan */}
              <div>
                <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 text-emerald-700" />
                  Keterangan / Rincian di Kuitansi (Opsional)
                </label>
                <input
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder={
                    formGroup === 'spp'
                      ? 'Contoh: Pembayaran SPP manual / subsidi / titipan'
                      : 'Contoh: Biaya transportasi, tiket masuk & snack anak'
                  }
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Status & Method */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Status Pembayaran</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as SppInvoice['status'])}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="LUNAS">LUNAS (Sudah Dibayar - Terbit Kuitansi)</option>
                    <option value="BELUM DIBAYAR">BELUM DIBAYAR (Tagihan)</option>
                    <option value="MENUNGGU VERIFIKASI">MENUNGGU VERIFIKASI</option>
                  </select>
                </div>

                {formStatus === 'LUNAS' ? (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Metode Pembayaran</label>
                    <select
                      value={formPaymentMethod}
                      onChange={(e) =>
                        setFormPaymentMethod(
                          e.target.value as NonNullable<SppInvoice['paymentMethod']>
                        )
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {PAYMENT_METHODS.map((method) => (
                        <option key={method} value={method}>
                          {method}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Tanggal Jatuh Tempo</label>
                    <input
                      type="date"
                      value={formDueDate}
                      onChange={(e) => setFormDueDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                )}

                {!editingInvoice && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      No. Kuitansi / Tagihan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={formManualId}
                      onChange={(e) => setFormManualId(e.target.value)}
                      placeholder="Kosongkan agar otomatis"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                )}

                {formStatus === 'LUNAS' && (
                  <>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Tanggal & Jam Bayar (Manual)
                      </label>
                      <input
                        type="text"
                        value={formPaidDate}
                        onChange={(e) => setFormPaidDate(e.target.value)}
                        placeholder="Contoh: 23/11/2026, 09.15"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className={editingInvoice ? '' : 'sm:col-span-2'}>
                      <label className="block font-bold text-slate-700 mb-1">
                        Nomor Referensi Kuitansi (Opsional)
                      </label>
                      <input
                        type="text"
                        value={formTransactionRef}
                        onChange={(e) => setFormTransactionRef(e.target.value)}
                        placeholder="Kosongkan untuk generate otomatis"
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Lampiran Bukti Pembayaran (Optional in Form Modal) */}
              <div className="p-3.5 bg-sky-50/70 border border-sky-200 rounded-2xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-sky-950 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-sky-700" />
                    Import Bukti Pembayaran (PDF, JPEG, PNG, atau File Lainnya)
                  </label>
                  {formProofDraft && (
                    <button
                      type="button"
                      onClick={() => setFormProofDraft(null)}
                      className="text-[11px] font-bold text-rose-600 hover:text-rose-800 cursor-pointer"
                    >
                      Hapus File
                    </button>
                  )}
                </div>

                {formProofDraft ? (
                  <div className="p-2.5 bg-white border border-sky-200 rounded-xl flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isProofImage(formProofDraft.fileType, formProofDraft.url, formProofDraft.fileName) ? (
                        <img
                          src={formProofDraft.url}
                          alt="Preview Bukti"
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                          <FileIcon className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 truncate">{formProofDraft.fileName}</div>
                        <div className="text-[10px] text-slate-500">
                          {formProofDraft.fileType || 'Dokumen Bukti Pembayaran'}
                        </div>
                      </div>
                    </div>
                    <label className="px-3 py-1.5 bg-sky-100 hover:bg-sky-200 text-sky-800 font-bold rounded-lg cursor-pointer shrink-0">
                      Ganti File
                      <input
                        type="file"
                        className="hidden"
                        onChange={(e) => {
                          void handleProofFileSelected(e.target.files?.[0], 'formModal');
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 px-4 py-3 bg-white hover:bg-sky-50 border border-dashed border-sky-300 rounded-xl text-sky-800 font-bold cursor-pointer transition-colors">
                    <Upload className="w-4 h-4" />
                    <span>
                      {isReadingProof ? 'Memproses file...' : 'Pilih File Bukti (PDF, JPG, JPEG, PNG, DOC, dll)'}
                    </span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        void handleProofFileSelected(e.target.files?.[0], 'formModal');
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>

              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-semibold">
                  {formError}
                </div>
              )}

              {/* Modal Actions */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveForm(false)}
                  className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl shadow-sm cursor-pointer"
                >
                  {editingInvoice ? 'Simpan Perubahan' : 'Simpan Data'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveForm(true)}
                  className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-emerald-950 font-extrabold rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Simpan & Cetak Kuitansi PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ONLINE PAYMENT MODAL */}
      {isPayModalOpen && selectedInvoice && canManageSpp && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="p-5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-amber-300" />
                  Pembayaran Tagihan Santri
                </h3>
                <p className="text-xs text-emerald-100">
                  {selectedInvoice.category} - {selectedInvoice.monthYear}
                </p>
              </div>
              <button
                onClick={() => setIsPayModalOpen(false)}
                className="p-1 text-emerald-200 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 flex justify-between items-center">
                <div>
                  <span className="text-[10px] text-emerald-700 uppercase font-bold block">
                    Santri: {selectedInvoice.studentName}
                  </span>
                  <span className="text-xs font-bold text-slate-800">Nominal Pembayaran</span>
                </div>
                <span className="text-xl font-black text-emerald-950 font-mono">
                  Rp {selectedInvoice.amount.toLocaleString('id-ID')}
                </span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-2">
                  Pilih Metode Pembayaran:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'Tunai / Kas Sekolah', label: 'Tunai / Kas Sekolah', icon: Banknote },
                    { id: 'QRIS', label: 'QRIS (Semua Bank & e-Wallet)', icon: QrCode },
                    { id: 'Transfer BSI', label: 'BSI (Bank Syariah Indonesia)', icon: Building2 },
                    { id: 'Transfer BCA', label: 'BCA Virtual Account', icon: Building2 },
                    { id: 'GoPay / e-Wallet', label: 'GoPay / OVO / Dana', icon: Wallet }
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id as SppInvoice['paymentMethod'])}
                      className={`p-3 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                        paymentMethod === m.id
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-bold shadow-xs'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <m.icon className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span className="text-xs">{m.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {paymentMethod === 'QRIS' ? (
                <div className="p-4 bg-slate-900 rounded-2xl text-white text-center space-y-2">
                  <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider block">
                    QRIS Standar Pembayaran Nasional
                  </span>
                  <div className="w-36 h-36 mx-auto bg-white p-2 rounded-xl flex items-center justify-center">
                    <QrCode className="w-32 h-32 text-slate-900" />
                  </div>
                  <p className="text-[11px] text-slate-300">
                    Buka BCA Mobile, Livin, BSI Mobile, GoPay, atau Dana lalu scan kode di atas
                  </p>
                </div>
              ) : paymentMethod === 'Tunai / Kas Sekolah' ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-900">
                  Pembayaran tunai diterima langsung oleh Bendahara / Tata Usaha TK Islam Al Mishbah.
                </div>
              ) : (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 text-slate-700">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold">Nomor Virtual Account:</span>
                    <span className="font-mono font-black text-emerald-800 text-sm bg-white px-2 py-0.5 rounded border border-slate-200">
                      8899-0189-234101
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-[11px] text-slate-500">
                    <span>Atas Nama:</span>
                    <span className="font-semibold text-slate-800">
                      TK ISLAM AL MISHBAH ({selectedInvoice.studentName})
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  No. Referensi / Catatan Manual (Opsional):
                </label>
                <input
                  type="text"
                  value={payTransactionRef}
                  onChange={(e) => setPayTransactionRef(e.target.value)}
                  placeholder="Contoh: Nota Kas #12 / Bukti Transfer (kosongkan jika otomatis)"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Lampirkan Bukti Transfer / Struk (PDF, JPEG, atau File Lain - Opsional):
                </label>
                {payProofDraft ? (
                  <div className="p-2.5 bg-sky-50 border border-sky-200 rounded-xl flex items-center justify-between gap-2">
                    <span className="font-semibold text-sky-900 truncate">{payProofDraft.fileName}</span>
                    <button
                      type="button"
                      onClick={() => setPayProofDraft(null)}
                      className="text-rose-600 font-bold text-[11px] cursor-pointer shrink-0"
                    >
                      Hapus
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 px-3 py-2.5 bg-slate-50 hover:bg-sky-50 border border-dashed border-slate-300 rounded-xl text-slate-700 font-bold cursor-pointer">
                    <Upload className="w-4 h-4 text-sky-600" />
                    <span>Pilih File Bukti Pembayaran</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        void handleProofFileSelected(e.target.files?.[0], 'payModal');
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>

              <div className="pt-2">
                <button
                  onClick={handleConfirmPayment}
                  className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-5 h-5" />
                  Konfirmasi Pembayaran (Lunas & Terbit Kuitansi)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && canManageSpp && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-rose-100 text-rose-600 rounded-2xl shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Konfirmasi Hapus Data</h3>
                <p className="text-xs text-slate-600 mt-1">
                  {deleteTarget.mode === 'single'
                    ? `Apakah Anda yakin ingin menghapus data "${deleteTarget.invoice.category}" milik ${deleteTarget.invoice.studentName} (${deleteTarget.invoice.monthYear})?`
                    : `Apakah Anda yakin ingin menghapus ${deleteTarget.ids.length} data pembayaran yang dipilih?`}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Ya, Hapus Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DEDICATED IMPORT BUKTI PEMBAYARAN MODAL */}
      {isProofImportModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden my-8">
            <div className="p-5 bg-gradient-to-r from-sky-700 to-emerald-700 text-white flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-base flex items-center gap-2">
                  <Upload className="w-5 h-5 text-amber-300" />
                  Import Bukti Pembayaran
                </h3>
                <p className="text-xs text-sky-100 mt-0.5">
                  Unggah bukti transfer atau kuitansi format PDF, JPEG, PNG, maupun file lainnya.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsProofImportModalOpen(false)}
                className="p-1 text-sky-100 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Pilih Tagihan / Data Pembayaran:
                </label>
                {userInvoices.length === 0 ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900">
                    Belum ada data pembayaran. Silakan buat data SPP/Kegiatan terlebih dahulu melalui tombol Input Manual SPP.
                  </div>
                ) : (
                  <select
                    value={proofTargetInvoiceId}
                    onChange={(e) => setProofTargetInvoiceId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {userInvoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.studentName} — {inv.category} ({inv.monthYear}) • Rp{' '}
                        {inv.amount.toLocaleString('id-ID')} [{inv.status}]
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  File Bukti Pembayaran (PDF, JPEG, PNG, Word, Excel, dll):
                </label>
                {proofImportDraft ? (
                  <div className="p-3.5 bg-sky-50 border border-sky-200 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {isProofImage(
                          proofImportDraft.fileType,
                          proofImportDraft.url,
                          proofImportDraft.fileName
                        ) ? (
                          <img
                            src={proofImportDraft.url}
                            alt="Preview Bukti"
                            className="w-14 h-14 rounded-xl object-cover border border-sky-200 shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                            <FileIcon className="w-7 h-7" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-extrabold text-slate-900 truncate">
                            {proofImportDraft.fileName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Tipe: {proofImportDraft.fileType || 'File Dokumen'}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setProofImportDraft(null)}
                        className="px-2.5 py-1 bg-white border border-rose-200 text-rose-600 font-bold rounded-lg cursor-pointer shrink-0"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center gap-2 p-6 bg-slate-50 hover:bg-sky-50/70 border-2 border-dashed border-sky-300 rounded-2xl text-center cursor-pointer transition-colors">
                    <div className="p-3 bg-sky-100 text-sky-700 rounded-2xl">
                      <FileImage className="w-6 h-6" />
                    </div>
                    <div className="font-extrabold text-slate-800 text-sm">
                      {isReadingProof
                        ? 'Sedang membaca file...'
                        : 'Klik untuk Pilih File Bukti Pembayaran'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Mendukung PDF, JPG / JPEG, PNG, WEBP, DOC, XLS, atau format file lainnya (maks. 4 MB)
                    </div>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        void handleProofFileSelected(e.target.files?.[0], 'importModal');
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Metode Pembayaran</label>
                  <select
                    value={proofImportMethod}
                    onChange={(e) =>
                      setProofImportMethod(
                        e.target.value as NonNullable<SppInvoice['paymentMethod']>
                      )
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-semibold text-slate-800"
                  >
                    {PAYMENT_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </select>
                </div>

                {canManageSpp ? (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Update Status</label>
                    <select
                      value={proofImportStatus}
                      onChange={(e) => setProofImportStatus(e.target.value as SppInvoice['status'])}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-800"
                    >
                      <option value="LUNAS">LUNAS (Terverifikasi)</option>
                      <option value="MENUNGGU VERIFIKASI">MENUNGGU VERIFIKASI</option>
                      <option value="BELUM DIBAYAR">BELUM DIBAYAR</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Status Setelah Upload</label>
                    <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-xl font-bold text-amber-800">
                      MENUNGGU VERIFIKASI
                    </div>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    No. Referensi / Catatan Transfer (Opsional)
                  </label>
                  <input
                    type="text"
                    value={proofImportRef}
                    onChange={(e) => setProofImportRef(e.target.value)}
                    placeholder="Contoh: TRF-BSI-231126"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono text-slate-800"
                  />
                </div>
              </div>

              {proofImportError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-semibold">
                  {proofImportError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsProofImportModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isReadingProof || userInvoices.length === 0}
                  onClick={handleSaveImportedProof}
                  className="px-5 py-2.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-extrabold rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Simpan Bukti Pembayaran
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PREVIEW & DOWNLOAD BUKTI PEMBAYARAN MODAL */}
      {previewProofInvoice && previewProofInvoice.paymentProofUrl && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-8">
            <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm sm:text-base truncate">
                  Bukti Pembayaran — {previewProofInvoice.studentName}
                </h3>
                <p className="text-[11px] text-emerald-50 truncate">
                  {previewProofInvoice.category} ({previewProofInvoice.monthYear}) •{' '}
                  {previewProofInvoice.paymentProofName || 'Dokumen Bukti'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProofInvoice(null)}
                className="p-1.5 text-emerald-100 hover:text-white rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden flex items-center justify-center min-h-[240px] max-h-[60vh]">
                {isProofImage(
                  previewProofInvoice.paymentProofType,
                  previewProofInvoice.paymentProofUrl,
                  previewProofInvoice.paymentProofName
                ) ? (
                  <img
                    src={previewProofInvoice.paymentProofUrl}
                    alt={previewProofInvoice.paymentProofName || 'Bukti Pembayaran'}
                    className="max-h-[58vh] w-auto object-contain"
                  />
                ) : isProofPdf(
                    previewProofInvoice.paymentProofType,
                    previewProofInvoice.paymentProofUrl,
                    previewProofInvoice.paymentProofName
                  ) ? (
                  <iframe
                    src={previewProofInvoice.paymentProofUrl}
                    title={previewProofInvoice.paymentProofName || 'Preview PDF Bukti Pembayaran'}
                    className="w-full h-[55vh] border-0 bg-white"
                  />
                ) : (
                  <div className="p-8 text-center space-y-2">
                    <div className="w-14 h-14 mx-auto bg-sky-100 text-sky-700 rounded-2xl flex items-center justify-center">
                      <FileIcon className="w-7 h-7" />
                    </div>
                    <div className="font-extrabold text-slate-800 text-sm">
                      {previewProofInvoice.paymentProofName || 'File Bukti Pembayaran'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Format file: {previewProofInvoice.paymentProofType || 'Dokumen'} — klik Unduh File untuk membuka di perangkat Anda.
                    </div>
                  </div>
                )}
              </div>

              {previewProofInvoice.paymentProofUploadedAt && (
                <div className="text-[11px] text-slate-500">
                  Diunggah pada: {previewProofInvoice.paymentProofUploadedAt}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  {canManageSpp && (
                    <button
                      type="button"
                      onClick={() => {
                        removeSppPaymentProof(previewProofInvoice.id);
                        showToast('Lampiran bukti pembayaran dihapus.');
                        setPreviewProofInvoice(null);
                      }}
                      className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-xl flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus Bukti
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const target = previewProofInvoice;
                      setPreviewProofInvoice(null);
                      openProofImportModal(target);
                    }}
                    className="px-3 py-2 bg-sky-50 hover:bg-sky-100 text-sky-800 font-bold rounded-xl flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" /> Ganti File
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    triggerProofDownload(
                      previewProofInvoice.paymentProofUrl!,
                      previewProofInvoice.paymentProofName || `Bukti_${previewProofInvoice.id}`
                    )
                  }
                  className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Unduh File Bukti
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
