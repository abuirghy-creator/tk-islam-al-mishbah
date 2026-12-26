import {
  Announcement,
  HalaqohAssessment,
  SchoolProfile,
  ShareSettingsConfig,
  Student
} from '../types';
import { getShareableBaseUrl } from './portalLinks';
import { MutabaahSignersResult } from './reportSignatures';

export const DEFAULT_SHARE_SETTINGS: ShareSettingsConfig = {
  enabled: true,
  countryCode: '62',
  includePortalLink: true,
  includeSchoolHeader: true,
  includeSignaturesInMessage: true,
  autoDownloadPdfOnShare: true,
  announcementHeaderTemplate:
    "Assalamu'alaikum Wr. Wb.\nYth. Bapak/Ibu *{{nama_ortu}}* (Wali Santri *{{nama_siswa}}* - {{kelas}}),\nBerikut kami sampaikan pengumuman resmi dari *{{sekolah}}*:",
  mutabaahHeaderTemplate:
    "Assalamu'alaikum Wr. Wb.\nYth. Bapak/Ibu *{{nama_ortu}}* (Wali Santri *{{nama_siswa}}* - {{kelas}}),\nBerikut kami kirimkan ringkasan & file *PDF Laporan Mutabaah Halaqoh (2 Lembar)* ananda:",
  closingMessageTemplate:
    "Jazakumullahu khairan katsiran atas perhatian dan kerja sama Ayah/Bunda.\nWassalamu'alaikum Wr. Wb."
};

export const normalizeShareSettings = (
  raw?: Partial<ShareSettingsConfig> | null
): ShareSettingsConfig => {
  const cleanCode = (raw?.countryCode || DEFAULT_SHARE_SETTINGS.countryCode)
    .replace(/[^\d]/g, '')
    .trim();

  return {
    enabled: raw?.enabled ?? DEFAULT_SHARE_SETTINGS.enabled,
    countryCode: cleanCode || '62',
    includePortalLink: raw?.includePortalLink ?? DEFAULT_SHARE_SETTINGS.includePortalLink,
    includeSchoolHeader: raw?.includeSchoolHeader ?? DEFAULT_SHARE_SETTINGS.includeSchoolHeader,
    includeSignaturesInMessage:
      raw?.includeSignaturesInMessage ?? DEFAULT_SHARE_SETTINGS.includeSignaturesInMessage,
    autoDownloadPdfOnShare:
      raw?.autoDownloadPdfOnShare ?? DEFAULT_SHARE_SETTINGS.autoDownloadPdfOnShare,
    announcementHeaderTemplate:
      typeof raw?.announcementHeaderTemplate === 'string' && raw.announcementHeaderTemplate.trim()
        ? raw.announcementHeaderTemplate
        : DEFAULT_SHARE_SETTINGS.announcementHeaderTemplate,
    mutabaahHeaderTemplate:
      typeof raw?.mutabaahHeaderTemplate === 'string' && raw.mutabaahHeaderTemplate.trim()
        ? raw.mutabaahHeaderTemplate
        : DEFAULT_SHARE_SETTINGS.mutabaahHeaderTemplate,
    closingMessageTemplate:
      typeof raw?.closingMessageTemplate === 'string' && raw.closingMessageTemplate.trim()
        ? raw.closingMessageTemplate
        : DEFAULT_SHARE_SETTINGS.closingMessageTemplate
  };
};

export const normalizeWhatsAppPhone = (
  rawPhone?: string,
  countryCode = '62'
): string => {
  if (!rawPhone) return '';
  let digits = rawPhone.replace(/[^\d]/g, '');
  if (!digits) return '';

  const cc = (countryCode || '62').replace(/[^\d]/g, '') || '62';

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0')) {
    digits = `${cc}${digits.slice(1)}`;
  } else if (digits.startsWith('8') && digits.length >= 8 && digits.length <= 13) {
    digits = `${cc}${digits}`;
  }

  if (digits.length < 9 || digits.length > 16) {
    return '';
  }
  return digits;
};

export const hasValidWhatsAppPhone = (
  rawPhone?: string,
  countryCode = '62'
): boolean => {
  return normalizeWhatsAppPhone(rawPhone, countryCode).length >= 9;
};

export const buildWhatsAppDirectUrl = (
  rawPhone: string | undefined,
  message: string,
  countryCode = '62'
): string => {
  const normalized = normalizeWhatsAppPhone(rawPhone, countryCode);
  const encodedText = encodeURIComponent(message);
  if (normalized) {
    return `https://wa.me/${normalized}?text=${encodedText}`;
  }
  return `https://wa.me/?text=${encodedText}`;
};

export const renderShareTemplate = (
  template: string,
  vars: Record<string, string>
): string => {
  return Object.entries(vars).reduce((acc, [key, value]) => {
    const pattern = new RegExp(`{{\\s*${key}\\s*}}`, 'gi');
    return acc.replace(pattern, value || '-');
  }, template);
};

export const getParentPortalUrl = (): string => {
  const base = getShareableBaseUrl();
  return base ? `${base}/?portal=ortu` : '/?portal=ortu';
};

export const composeAnnouncementWhatsAppMessage = (params: {
  announcement: Announcement;
  schoolProfile: SchoolProfile;
  settings: ShareSettingsConfig;
  student?: Student;
}): string => {
  const { announcement, schoolProfile, settings, student } = params;
  const normalized = normalizeShareSettings(settings);

  const header = renderShareTemplate(normalized.announcementHeaderTemplate, {
    nama_ortu: student?.parentName || 'Orang Tua / Wali Murid',
    nama_siswa: student?.name || 'Ananda',
    kelas: student?.className || schoolProfile.name,
    halaqoh: student?.halaqohGroup || '-',
    sekolah: schoolProfile.name
  });

  const sections: string[] = [header];

  sections.push(
    `\n*${announcement.title}*\n` +
      `Kategori: ${announcement.category}\n` +
      `Tanggal: ${announcement.date}\n\n` +
      `${announcement.content}`
  );

  if (normalized.includeSchoolHeader) {
    sections.push(
      `\n_${schoolProfile.name}_\n${schoolProfile.address} • Telp: ${schoolProfile.phone}`
    );
  }

  if (normalized.includePortalLink) {
    sections.push(`\n🔗 Portal Wali Murid: ${getParentPortalUrl()}`);
  }

  if (normalized.closingMessageTemplate.trim()) {
    sections.push(`\n${normalized.closingMessageTemplate.trim()}`);
  }

  return sections.join('\n');
};

const isIqroRecord = (item: HalaqohAssessment): boolean =>
  item.category === 'Iqro' ||
  item.type === 'Membaca Iqro' ||
  item.type === 'Tilawati/Iqro';

export const composeMutabaahWhatsAppMessage = (params: {
  student: Student;
  assessments: HalaqohAssessment[];
  schoolProfile: SchoolProfile;
  settings: ShareSettingsConfig;
  signers: MutabaahSignersResult;
  focusedAssessment?: HalaqohAssessment;
  pdfFileName?: string;
}): string => {
  const {
    student,
    assessments,
    schoolProfile,
    settings,
    signers,
    focusedAssessment,
    pdfFileName
  } = params;
  const normalized = normalizeShareSettings(settings);

  const studentRecords = assessments.filter((a) => a.studentId === student.id);
  const latestTahfidz =
    focusedAssessment && !isIqroRecord(focusedAssessment)
      ? focusedAssessment
      : studentRecords.find((a) => !isIqroRecord(a));
  const latestIqro =
    focusedAssessment && isIqroRecord(focusedAssessment)
      ? focusedAssessment
      : studentRecords.find((a) => isIqroRecord(a));

  const header = renderShareTemplate(normalized.mutabaahHeaderTemplate, {
    nama_ortu: student.parentName || 'Orang Tua / Wali Murid',
    nama_siswa: student.name,
    kelas: student.className,
    halaqoh: signers.halaqohShortGroupName || student.halaqohGroup,
    sekolah: schoolProfile.name
  });

  const lines: string[] = [header];

  lines.push(
    `\n*Data Santri:*\n` +
      `• Nama: ${student.name} (${student.id})\n` +
      `• Kelas: ${student.className}\n` +
      `• Kelompok Halaqoh: ${signers.halaqohShortGroupName || student.halaqohGroup}`
  );

  if (latestTahfidz) {
    lines.push(
      `\n*Lembar 1 — Tahfidz Al-Qur'an (${latestTahfidz.date}):*\n` +
        `• Materi: ${latestTahfidz.surahOrJilid} (${latestTahfidz.type})\n` +
        `• Skor: Kelancaran ${latestTahfidz.kelancaranScore}/5 | Makhorijul Huruf ${latestTahfidz.makhorijulHurufScore}/5 | Tajwid ${latestTahfidz.ahkamTajwidScore}/5\n` +
        `• Predikat: *${latestTahfidz.grade}* (${latestTahfidz.passed ? 'Tuntas / Lanjut' : 'Perlu Murojaah'})\n` +
        `• Catatan Guru: _"${latestTahfidz.teacherNote}"_`
    );
  } else {
    lines.push(`\n*Lembar 1 — Tahfidz Al-Qur'an:* Belum ada setoran baru tercatat.`);
  }

  if (latestIqro) {
    const iqroMaterial =
      latestIqro.iqroJilid && latestIqro.iqroPage
        ? `${latestIqro.iqroJilid} • ${latestIqro.iqroPage}`
        : latestIqro.surahOrJilid;
    lines.push(
      `\n*Lembar 2 — Membaca Iqro / Tilawati (${latestIqro.date}):*\n` +
        `• Jilid & Halaman: ${iqroMaterial}\n` +
        `• Skor: Huruf & Harakat ${latestIqro.kelancaranScore}/5 | Sambung Kata ${latestIqro.makhorijulHurufScore}/5 | Panjang-Pendek ${latestIqro.ahkamTajwidScore}/5\n` +
        `• Predikat: *${latestIqro.grade}* (${latestIqro.passed ? 'Lanjut Halaman' : 'Ulang Halaman'})\n` +
        `• Catatan Guru: _"${latestIqro.teacherNote}"_`
    );
  } else {
    lines.push(`\n*Lembar 2 — Membaca Iqro:* Belum ada simak bacaan baru tercatat.`);
  }

  if (normalized.includeSignaturesInMessage) {
    lines.push(
      `\n*Tertanda Pengesahan Laporan:*\n` +
        `• Kepala Sekolah: ${signers.principalName}\n` +
        `• ${signers.classTeacherTitle}: ${signers.classTeacherName}\n` +
        `• Pengampu Halaqoh: ${signers.halaqohMentorName}`
    );
  }

  if (pdfFileName) {
    lines.push(`\n📎 Lampiran File PDF: *${pdfFileName}*`);
  }

  if (normalized.includeSchoolHeader) {
    lines.push(`\n_${schoolProfile.name}_ • ${schoolProfile.address}`);
  }

  if (normalized.includePortalLink) {
    lines.push(`\n🔗 Buka Portal Wali Murid: ${getParentPortalUrl()}`);
  }

  if (normalized.closingMessageTemplate.trim()) {
    lines.push(`\n${normalized.closingMessageTemplate.trim()}`);
  }

  return lines.join('\n');
};

export const canNativeSharePdfFile = (file?: File): boolean => {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  if (typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const testFile =
      file || new File(['pdf'], 'laporan.pdf', { type: 'application/pdf' });
    return navigator.canShare({ files: [testFile] });
  } catch {
    return false;
  }
};

export const sharePdfFileViaWebShare = async (params: {
  blob: Blob;
  fileName: string;
  title: string;
  text: string;
}): Promise<{ shared: boolean; reason?: string }> => {
  const { blob, fileName, title, text } = params;
  const pdfFile = new File([blob], fileName, { type: 'application/pdf' });

  if (!canNativeSharePdfFile(pdfFile)) {
    return {
      shared: false,
      reason: 'Perangkat/browser desktop tidak mendukung lampiran file langsung via Web Share. File PDF telah diunduh untuk dilampirkan di WhatsApp.'
    };
  }

  try {
    await navigator.share({
      title,
      text,
      files: [pdfFile]
    });
    return { shared: true };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { shared: false, reason: 'Berbagi file dibatalkan.' };
    }
    return {
      shared: false,
      reason: 'Gagal membuka menu share perangkat. File PDF telah diunduh agar bisa dilampirkan manual di WhatsApp.'
    };
  }
};
