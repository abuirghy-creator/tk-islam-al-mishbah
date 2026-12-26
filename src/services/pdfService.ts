import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { SCHOOL_ASSETS } from '../assets/images';
import {
  StudentAttendanceRecord,
  TeacherAttendanceRecord,
  Student,
  Teacher,
  Staff,
  HalaqohAssessment,
  SppInvoice,
  SchoolProfile
} from '../types';
import {
  ReportSignatureContext,
  getSchoolHeaderMeta,
  resolvePrincipalName,
  resolveHalaqohMentor,
  resolveStudentAttendanceSigner,
  resolvePersonnelAttendanceSigner,
  resolveMutabaahSigners
} from '../utils/reportSignatures';

const cachedLogoPngMap = new Map<string, string>();
const inflightLogoLoads = new Map<string, Promise<string | null>>();

const renderSquareLogoPng = (src: string): Promise<string | null> => {
  if (!src) return Promise.resolve(null);
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(src.startsWith('data:image/png') ? src : null);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => {
      resolve(null);
    }, 3500);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 240;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        const naturalW = img.naturalWidth || size;
        const naturalH = img.naturalHeight || size;
        const scale = Math.min(size / naturalW, size / naturalH);
        const drawW = naturalW * scale;
        const drawH = naturalH * scale;
        const offsetX = (size - drawW) / 2;
        const offsetY = (size - drawH) / 2;
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };

    img.src = src;
  });
};

export const preloadSchoolLogoForPdf = (logoUrl?: string): Promise<string | null> => {
  const targetSrc = logoUrl || SCHOOL_ASSETS.logo;
  const existing = cachedLogoPngMap.get(targetSrc);
  if (existing) return Promise.resolve(existing);

  const inflight = inflightLogoLoads.get(targetSrc);
  if (inflight) return inflight;

  const task = (async () => {
    const png = await renderSquareLogoPng(targetSrc);
    if (png) {
      cachedLogoPngMap.set(targetSrc, png);
      return png;
    }
    if (targetSrc !== SCHOOL_ASSETS.logo) {
      const fallbackPng = await preloadSchoolLogoForPdf(SCHOOL_ASSETS.logo);
      if (fallbackPng) {
        cachedLogoPngMap.set(targetSrc, fallbackPng);
        return fallbackPng;
      }
    }
    return null;
  })().finally(() => {
    inflightLogoLoads.delete(targetSrc);
  });

  inflightLogoLoads.set(targetSrc, task);
  return task;
};

const getCachedSchoolLogoPng = (logoUrl?: string): string | null => {
  const targetSrc = logoUrl || SCHOOL_ASSETS.logo;
  const cached = cachedLogoPngMap.get(targetSrc);
  if (cached) return cached;

  if (typeof window !== 'undefined') {
    void preloadSchoolLogoForPdf(targetSrc);
  }

  const defaultCached = cachedLogoPngMap.get(SCHOOL_ASSETS.logo);
  if (defaultCached) return defaultCached;

  if (targetSrc.startsWith('data:image/png')) return targetSrc;
  if (SCHOOL_ASSETS.logo.startsWith('data:image/png')) return SCHOOL_ASSETS.logo;
  return null;
};

const loadSchoolLogoPngDataUrl = async (logoUrl?: string): Promise<string | null> => {
  const targetSrc = logoUrl || SCHOOL_ASSETS.logo;
  const exact = cachedLogoPngMap.get(targetSrc);
  if (exact) return exact;
  return preloadSchoolLogoForPdf(targetSrc);
};

if (typeof window !== 'undefined') {
  void preloadSchoolLogoForPdf(SCHOOL_ASSETS.logo);
}

const drawPdfLogoBadge = (
  doc: jsPDF,
  logoDataUrl: string | null,
  x: number,
  y: number,
  size: number,
  borderRgb: [number, number, number] = [5, 150, 105]
) => {
  const centerX = x + size / 2;
  const centerY = y + size / 2;
  const radius = size / 2;

  doc.setFillColor(255, 255, 255);
  doc.circle(centerX, centerY, radius, 'F');
  doc.setDrawColor(borderRgb[0], borderRgb[1], borderRgb[2]);
  doc.setLineWidth(0.45);
  doc.circle(centerX, centerY, radius, 'S');

  if (logoDataUrl) {
    const padding = size * 0.12;
    doc.addImage(
      logoDataUrl,
      'PNG',
      x + padding,
      y + padding,
      size - padding * 2,
      size - padding * 2
    );
  }
};

const fitFontSizeForWidth = (
  doc: jsPDF,
  text: string,
  maxWidth: number,
  initialSize: number,
  minSize: number,
  fontStyle: 'normal' | 'bold' | 'italic' = 'bold'
): number => {
  doc.setFont('helvetica', fontStyle);
  let size = initialSize;
  doc.setFontSize(size);
  while (size > minSize && doc.getTextWidth(text) > maxWidth) {
    size = Number((size - 0.5).toFixed(1));
    doc.setFontSize(size);
  }
  return size;
};

const drawWrappedHeaderLines = (
  doc: jsPDF,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2
): number => {
  const lines = doc.splitTextToSize(text, maxWidth).slice(0, maxLines);
  lines.forEach((line: string, index: number) => {
    doc.text(line, centerX, startY + index * lineHeight, { align: 'center' });
  });
  return startY + lines.length * lineHeight;
};

const drawPortraitAttendanceKopSurat = (
  doc: jsPDF,
  logoDataUrl: string | null,
  headerMeta: ReturnType<typeof getSchoolHeaderMeta>
): number => {
  doc.setFillColor(5, 150, 105);
  doc.rect(0, 0, 210, 7, 'F');

  // Logo badge cleanly positioned on the left (x: 15..35, y: 12..32)
  drawPdfLogoBadge(doc, logoDataUrl, 15, 12, 20, [5, 150, 105]);

  // Text strictly bounded inside x: 42..194 (width 152mm, center 118mm)
  const textCenterX = 118;
  const maxTextWidth = 152;
  const schoolTitle = headerMeta.schoolName.toUpperCase();

  const titleSize = fitFontSizeForWidth(doc, schoolTitle, maxTextWidth, 15, 11.5, 'bold');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(titleSize);
  doc.setTextColor(5, 150, 105);
  let curY = drawWrappedHeaderLines(doc, schoolTitle, textCenterX, 17.5, maxTextWidth, 5.2, 2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(75, 85, 99);
  curY = drawWrappedHeaderLines(doc, headerMeta.motto, textCenterX, curY + 0.5, maxTextWidth, 3.8, 2);

  doc.setFontSize(8.2);
  curY = drawWrappedHeaderLines(
    doc,
    `${headerMeta.address} | Telp: ${headerMeta.phone}`,
    textCenterX,
    curY + 0.4,
    maxTextWidth,
    3.7,
    2
  );
  curY = drawWrappedHeaderLines(
    doc,
    `${headerMeta.npsn} | Email: ${headerMeta.email}`,
    textCenterX,
    curY + 0.4,
    maxTextWidth,
    3.7,
    2
  );

  const dividerY = Math.max(36.5, curY + 1.5);
  doc.setDrawColor(5, 150, 105);
  doc.setLineWidth(0.8);
  doc.line(15, dividerY, 195, dividerY);
  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(0.3);
  doc.line(15, dividerY + 1.5, 195, dividerY + 1.5);

  return dividerY + 1.5;
};

const drawLandscapeAttendanceKopSurat = (
  doc: jsPDF,
  logoDataUrl: string | null,
  params: {
    schoolName: string;
    reportTitle: string;
    subtitle: string;
  }
): number => {
  doc.setFillColor(5, 150, 105);
  doc.rect(0, 0, 297, 6.5, 'F');

  // Logo badge cleanly positioned on the left (x: 15..33, y: 9..27)
  drawPdfLogoBadge(doc, logoDataUrl, 15, 9, 18, [5, 150, 105]);

  // Text strictly bounded inside x: 40..282 (width 242mm, center 161mm)
  const textCenterX = 161;
  const maxTextWidth = 240;
  const schoolTitle = params.schoolName.toUpperCase();

  const schoolSize = fitFontSizeForWidth(doc, schoolTitle, maxTextWidth, 14.5, 11, 'bold');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(schoolSize);
  doc.setTextColor(5, 150, 105);
  let curY = drawWrappedHeaderLines(doc, schoolTitle, textCenterX, 14.2, maxTextWidth, 5.0, 1);

  const reportSize = fitFontSizeForWidth(doc, params.reportTitle, maxTextWidth, 11, 8.5, 'bold');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(reportSize);
  doc.setTextColor(17, 24, 39);
  curY = drawWrappedHeaderLines(doc, params.reportTitle, textCenterX, curY + 0.6, maxTextWidth, 4.3, 2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(75, 85, 99);
  curY = drawWrappedHeaderLines(doc, params.subtitle, textCenterX, curY + 0.6, maxTextWidth, 3.8, 2);

  const dividerY = Math.max(29.5, curY + 1.4);
  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(0.6);
  doc.line(15, dividerY, 282, dividerY);

  return dividerY;
};

export const exportDailyAttendancePDF = async (
  date: string,
  className: string,
  records: StudentAttendanceRecord[],
  students: Student[],
  signatureCtx?: ReportSignatureContext
) => {
  const headerMeta = getSchoolHeaderMeta(signatureCtx?.schoolProfile);
  const logoDataUrl = await loadSchoolLogoPngDataUrl(signatureCtx?.schoolProfile?.logoUrl);
  const principalName = resolvePrincipalName(signatureCtx);
  const { signerName, signerTitle, halaqohMentorSummary } = resolveStudentAttendanceSigner(
    signatureCtx,
    className,
    students
  );
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  // Header / Kop Surat Resmi TK Al Mishbah
  const headerBottomY = drawPortraitAttendanceKopSurat(doc, logoDataUrl, headerMeta);
  const titleY = headerBottomY + 8.5;
  const metaY1 = titleY + 8;
  const metaY2 = metaY1 + 6;

  // Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(17, 24, 39);
  doc.text('LAPORAN PRESENSI HARIAN SISWA', 105, titleY, { align: 'center' });

  // Metadata block
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Tanggal: ${date}`, 15, metaY1);
  doc.text(
    `Kelas / Halaqoh: ${signatureCtx?.halaqohName || className || 'Semua Kelas & Halaqoh'}`,
    15,
    metaY2
  );
  doc.text(`Dicetak Pada: ${new Date().toLocaleString('id-ID')}`, 130, metaY1);
  doc.text(`Guru Pengampu: ${signerName}`, 130, metaY2);

  // Table Data
  const tableData = records.map((rec, index) => {
    const student = students.find((s) => s.id === rec.studentId);
    return [
      (index + 1).toString(),
      rec.studentId,
      rec.studentName,
      rec.className,
      rec.time,
      rec.status.toUpperCase(),
      rec.method,
      rec.notes || '-'
    ];
  });

  autoTable(doc, {
    startY: metaY2 + 6,
    head: [['No', 'ID / NIS', 'Nama Santri', 'Kelas', 'Jam', 'Status', 'Metode', 'Keterangan']],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 8.5
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      valign: 'middle'
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { halign: 'center', cellWidth: 26 },
      2: { cellWidth: 42 },
      3: { halign: 'center', cellWidth: 18 },
      4: { halign: 'center', cellWidth: 18 },
      5: { halign: 'center', cellWidth: 24 },
      6: { halign: 'center', cellWidth: 24 },
      7: { cellWidth: 'auto' }
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        const val = data.cell.raw;
        if (val === 'HADIR') {
          data.cell.styles.textColor = [5, 150, 105];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === 'TERLAMBAT') {
          data.cell.styles.textColor = [217, 119, 6];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === 'SAKIT' || val === 'IZIN') {
          data.cell.styles.textColor = [37, 99, 235];
        } else if (val === 'ALPA') {
          data.cell.styles.textColor = [220, 38, 38];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    }
  });

  // Calculate statistics
  const total = records.length;
  const hadir = records.filter((r) => r.status === 'Hadir').length;
  const terlambat = records.filter((r) => r.status === 'Terlambat').length;
  const izinSakit = records.filter((r) => r.status === 'Izin' || r.status === 'Sakit').length;
  const alpa = records.filter((r) => r.status === 'Alpa').length;

  const finalY = (doc as any).lastAutoTable.finalY + 10;

  // Summary box
  doc.setFillColor(243, 244, 246);
  doc.roundedRect(15, finalY, 180, 18, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(31, 41, 55);
  doc.text('REKAPITULASI PRESENSI:', 20, finalY + 7);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Total Terdata: ${total} Anak  |  Hadir: ${hadir}  |  Terlambat: ${terlambat}  |  Izin/Sakit: ${izinSakit}  |  Alpa: ${alpa}`,
    20,
    finalY + 13
  );

  // Signatures
  const signY = Math.min(finalY + 26, 238);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(55, 65, 81);
  doc.text('Mengetahui,', 20, signY);
  doc.text(`Kepala Sekolah ${headerMeta.schoolName}`, 20, signY + 5);

  doc.text(`${headerMeta.cityLabel}, ${date}`, 128, signY);
  doc.text(signerTitle, 128, signY + 5);

  // Stempel Digital Preview Note
  doc.setDrawColor(5, 150, 105);
  doc.setLineWidth(0.5);
  doc.circle(44, signY + 18, 10);
  doc.setFontSize(6);
  doc.setTextColor(5, 150, 105);
  doc.text('TK AL MISHBAH', 44, signY + 17, { align: 'center' });
  doc.text('TERVERIFIKASI', 44, signY + 20.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(17, 24, 39);
  doc.text(doc.splitTextToSize(`( ${principalName} )`, 70), 20, signY + 32);
  doc.text(doc.splitTextToSize(`( ${signerName} )`, 70), 128, signY + 32);

  if (halaqohMentorSummary) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.2);
    doc.setTextColor(75, 85, 99);
    doc.text(doc.splitTextToSize(halaqohMentorSummary, 178), 16, Math.min(signY + 42, 286));
  }

  doc.save(`Laporan_Presensi_TK_Al_Mishbah_${date}.pdf`);
};

export const exportMonthlyAttendancePDF = async (
  monthYear: string,
  className: string,
  students: Student[],
  records: StudentAttendanceRecord[],
  signatureCtx?: ReportSignatureContext
) => {
  const headerMeta = getSchoolHeaderMeta(signatureCtx?.schoolProfile);
  const logoDataUrl = await loadSchoolLogoPngDataUrl(signatureCtx?.schoolProfile?.logoUrl);
  const principalName = resolvePrincipalName(signatureCtx);
  const { signerName, signerTitle, halaqohMentorSummary } = resolveStudentAttendanceSigner(
    signatureCtx,
    className,
    students
  );
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  // Header Bar & Kop Surat
  const dividerY = drawLandscapeAttendanceKopSurat(doc, logoDataUrl, {
    schoolName: headerMeta.schoolName,
    reportTitle: 'REKAPITULASI PRESENSI BULANAN SISWA',
    subtitle: `Periode: ${monthYear}  |  Kelas / Halaqoh: ${signatureCtx?.halaqohName || className || 'Semua Kelas'}  |  Dicetak: ${new Date().toLocaleDateString('id-ID')}`
  });

  const tableData = students.map((std, idx) => {
    const studentRecords = records.filter((r) => r.studentId === std.id);
    const hadir = studentRecords.filter((r) => r.status === 'Hadir').length;
    const terlambat = studentRecords.filter((r) => r.status === 'Terlambat').length;
    const izin = studentRecords.filter((r) => r.status === 'Izin').length;
    const sakit = studentRecords.filter((r) => r.status === 'Sakit').length;
    const alpa = studentRecords.filter((r) => r.status === 'Alpa').length;
    const totalDay = Math.max(studentRecords.length, 20); // standard school days base
    const attendancePercentage = Math.round(((hadir + terlambat) / (totalDay || 1)) * 100);

    return [
      (idx + 1).toString(),
      std.id,
      std.name,
      std.className,
      hadir.toString(),
      terlambat.toString(),
      izin.toString(),
      sakit.toString(),
      alpa.toString(),
      `${Math.min(100, attendancePercentage)}%`,
      attendancePercentage >= 90 ? 'Sangat Baik' : attendancePercentage >= 75 ? 'Cukup Baik' : 'Perlu Perhatian'
    ];
  });

  autoTable(doc, {
    startY: dividerY + 4.5,
    head: [['No', 'NIS', 'Nama Santri', 'Kelas', 'Hadir', 'Telat', 'Izin', 'Sakit', 'Alpa', '% Kehadiran', 'Keterangan']],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 8.5
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      halign: 'center',
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 10 },
      1: { cellWidth: 26 },
      2: { halign: 'left', cellWidth: 60 },
      3: { cellWidth: 22 },
      4: { cellWidth: 16 },
      5: { cellWidth: 16 },
      6: { cellWidth: 16 },
      7: { cellWidth: 16 },
      8: { cellWidth: 16 },
      9: { cellWidth: 24, fontStyle: 'bold' },
      10: { cellWidth: 32 }
    }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 12;

  // Signature in landscape
  const signY = Math.min(finalY, 165);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(55, 65, 81);
  doc.text('Mengetahui,', 30, signY);
  doc.text(`Kepala Sekolah ${headerMeta.schoolName}`, 30, signY + 5);

  doc.text(`${headerMeta.cityLabel}, ${new Date().toLocaleDateString('id-ID')}`, 200, signY);
  doc.text(signerTitle, 200, signY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(17, 24, 39);
  doc.text(doc.splitTextToSize(`( ${principalName} )`, 85), 30, signY + 25);
  doc.text(doc.splitTextToSize(`( ${signerName} )`, 85), 200, signY + 25);

  if (halaqohMentorSummary) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(75, 85, 99);
    doc.text(doc.splitTextToSize(halaqohMentorSummary, 250), 30, Math.min(signY + 34, 202));
  }

  doc.save(`Rekap_Bulanan_TK_Al_Mishbah_${monthYear.replace(/\s+/g, '_')}.pdf`);
};

export const exportDailyTeacherAttendancePDF = async (
  date: string,
  records: TeacherAttendanceRecord[],
  teachers: Teacher[],
  staffList: Staff[] = [],
  categoryLabel = 'Guru & Karyawan',
  signatureCtx?: ReportSignatureContext
) => {
  const headerMeta = getSchoolHeaderMeta(signatureCtx?.schoolProfile);
  const logoDataUrl = await loadSchoolLogoPngDataUrl(signatureCtx?.schoolProfile?.logoUrl);
  const principalName = resolvePrincipalName({
    ...signatureCtx,
    teachers: signatureCtx?.teachers || teachers
  });
  const { signerName: staffSignerName, signerTitle: staffSignerTitle } = resolvePersonnelAttendanceSigner({
    ...signatureCtx,
    staff: signatureCtx?.staff?.length ? signatureCtx.staff : staffList
  });

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const headerBottomY = drawPortraitAttendanceKopSurat(doc, logoDataUrl, headerMeta);
  const titleY = headerBottomY + 8.5;
  const metaY1 = titleY + 8;
  const metaY2 = metaY1 + 6;

  const personnel = [
    ...teachers.map((t) => ({
      id: t.id,
      code: t.nuptk || t.id,
      name: t.name,
      category: 'Guru',
      roleLabel: t.assignedDuty || t.position
    })),
    ...staffList.map((s) => ({
      id: s.id,
      code: s.nip || s.id,
      name: s.name,
      category: 'Karyawan',
      roleLabel: `${s.position} (${s.department})`
    }))
  ];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(17, 24, 39);
  doc.text(`LAPORAN PRESENSI HARIAN ${categoryLabel.toUpperCase()}`, 105, titleY, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Tanggal: ${date}`, 15, metaY1);
  doc.text(`Total Pegawai (${categoryLabel}): ${personnel.length} Orang`, 15, metaY2);
  doc.text(`Dicetak Pada: ${new Date().toLocaleString('id-ID')}`, 125, metaY1);
  doc.text(`Status: Verifikasi Selfie & GPS Geofence`, 125, metaY2);

  const dayRecords = records.filter((r) => r.date === date);
  const personnelIds = new Set(personnel.map((p) => p.id));
  const personnelDayRecords = dayRecords.filter((r) => personnelIds.has(r.teacherId));

  const tableRows = personnel.map((person, idx) => {
    const rec = personnelDayRecords.find((r) => r.teacherId === person.id);
    return [
      (idx + 1).toString(),
      person.category,
      person.code,
      person.name,
      person.roleLabel,
      rec ? rec.time : '-',
      rec?.checkOutTime ? rec.checkOutTime : '-',
      rec ? rec.status.toUpperCase() : 'BELUM PRESENSI',
      rec?.location ? (rec.location.inRadius ? `Dalam (${rec.location.distanceMeters}m)` : `Luar (${rec.location.distanceMeters}m)`) : '-',
      rec?.notes || '-'
    ];
  });

  autoTable(doc, {
    startY: metaY2 + 6,
    head: [['No', 'Kategori', 'NUPTK / NIP', 'Nama Pegawai', 'Jabatan / Unit', 'Jam Masuk', 'Jam Keluar', 'Status', 'GPS', 'Keterangan']],
    body: tableRows,
    theme: 'grid',
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 7.2
    },
    styles: {
      fontSize: 7,
      cellPadding: 1.8,
      valign: 'middle'
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { halign: 'center', cellWidth: 15 },
      2: { halign: 'center', cellWidth: 20 },
      3: { cellWidth: 30 },
      4: { cellWidth: 22 },
      5: { halign: 'center', cellWidth: 14 },
      6: { halign: 'center', cellWidth: 14 },
      7: { halign: 'center', cellWidth: 22 },
      8: { halign: 'center', cellWidth: 16 },
      9: { cellWidth: 'auto' }
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 7) {
        const val = String(data.cell.raw || '');
        if (val === 'HADIR TEPAT WAKTU') {
          data.cell.styles.textColor = [5, 150, 105];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === 'TERLAMBAT') {
          data.cell.styles.textColor = [217, 119, 6];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === 'IZIN' || val === 'SAKIT' || val === 'CUTI') {
          data.cell.styles.textColor = [37, 99, 235];
        } else {
          data.cell.styles.textColor = [220, 38, 38];
        }
      }
    }
  });

  const tepatWaktu = personnelDayRecords.filter((r) => r.status === 'Hadir Tepat Waktu').length;
  const terlambat = personnelDayRecords.filter((r) => r.status === 'Terlambat').length;
  const izinSakitCuti = personnelDayRecords.filter((r) => r.status === 'Izin' || r.status === 'Sakit' || r.status === 'Cuti').length;
  const recordedCount = personnel.filter((p) => personnelDayRecords.some((r) => r.teacherId === p.id)).length;
  const belum = Math.max(0, personnel.length - recordedCount);

  const finalY = (doc as any).lastAutoTable.finalY + 10;

  doc.setFillColor(243, 244, 246);
  doc.roundedRect(15, finalY, 180, 18, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(31, 41, 55);
  doc.text(`REKAPITULASI PRESENSI HARIAN (${categoryLabel.toUpperCase()}):`, 20, finalY + 7);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Total: ${personnel.length}  |  Tepat Waktu: ${tepatWaktu}  |  Terlambat: ${terlambat}  |  Izin/Sakit/Cuti: ${izinSakitCuti}  |  Belum Presensi: ${belum}`,
    20,
    finalY + 13
  );

  const signY = Math.min(finalY + 26, 245);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(55, 65, 81);
  doc.text('Mengetahui,', 25, signY);
  doc.text(`Kepala Sekolah ${headerMeta.schoolName}`, 25, signY + 5);
  doc.text(`${headerMeta.cityLabel}, ${date}`, 132, signY);
  doc.text(staffSignerTitle, 132, signY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(17, 24, 39);
  doc.text(doc.splitTextToSize(`( ${principalName} )`, 72), 25, signY + 26);
  doc.text(doc.splitTextToSize(`( ${staffSignerName} )`, 72), 132, signY + 26);

  doc.save(`Laporan_Presensi_${categoryLabel.replace(/[^a-zA-Z0-9]+/g, '_')}_Harian_${date}.pdf`);
};

export const exportMonthlyTeacherAttendancePDF = async (
  monthLabel: string,
  yearMonthKey: string,
  teachers: Teacher[],
  records: TeacherAttendanceRecord[],
  staffList: Staff[] = [],
  categoryLabel = 'Guru & Karyawan',
  signatureCtx?: ReportSignatureContext
) => {
  const headerMeta = getSchoolHeaderMeta(signatureCtx?.schoolProfile);
  const logoDataUrl = await loadSchoolLogoPngDataUrl(signatureCtx?.schoolProfile?.logoUrl);
  const principalName = resolvePrincipalName({
    ...signatureCtx,
    teachers: signatureCtx?.teachers || teachers
  });
  const { signerName: staffSignerName, signerTitle: staffSignerTitle } = resolvePersonnelAttendanceSigner({
    ...signatureCtx,
    staff: signatureCtx?.staff?.length ? signatureCtx.staff : staffList
  });

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  const personnel = [
    ...teachers.map((t) => ({
      id: t.id,
      code: t.nuptk || t.id,
      name: t.name,
      category: 'Guru',
      roleLabel: t.assignedDuty || t.position
    })),
    ...staffList.map((s) => ({
      id: s.id,
      code: s.nip || s.id,
      name: s.name,
      category: 'Karyawan',
      roleLabel: `${s.position} (${s.department})`
    }))
  ];

  const dividerY = drawLandscapeAttendanceKopSurat(doc, logoDataUrl, {
    schoolName: headerMeta.schoolName,
    reportTitle: `REKAPITULASI PRESENSI BULANAN ${categoryLabel.toUpperCase()}`,
    subtitle: `Periode: ${monthLabel}  |  Kategori: ${categoryLabel} (${personnel.length} Orang)  |  Dicetak: ${new Date().toLocaleDateString('id-ID')}`
  });

  const monthRecords = yearMonthKey
    ? records.filter((r) => r.date.startsWith(yearMonthKey))
    : records;
  const personnelIds = new Set(personnel.map((p) => p.id));
  const filteredMonthRecords = monthRecords.filter((r) => personnelIds.has(r.teacherId));
  const activeDatesCount = new Set(filteredMonthRecords.map((r) => r.date)).size;

  const tableData = personnel.map((person, idx) => {
    const pRecs = filteredMonthRecords.filter((r) => r.teacherId === person.id);
    const tepatWaktu = pRecs.filter((r) => r.status === 'Hadir Tepat Waktu').length;
    const terlambat = pRecs.filter((r) => r.status === 'Terlambat').length;
    const izin = pRecs.filter((r) => r.status === 'Izin').length;
    const sakit = pRecs.filter((r) => r.status === 'Sakit').length;
    const cuti = pRecs.filter((r) => r.status === 'Cuti').length;
    const denominator = Math.max(activeDatesCount, pRecs.length, 1);
    const pct = Math.min(100, Math.round(((tepatWaktu + terlambat) / denominator) * 100));

    return [
      (idx + 1).toString(),
      person.category,
      person.code,
      person.name,
      person.roleLabel,
      tepatWaktu.toString(),
      terlambat.toString(),
      izin.toString(),
      sakit.toString(),
      cuti.toString(),
      pRecs.length.toString(),
      `${pct}%`,
      pct >= 90 ? 'Teladan' : pct >= 75 ? 'Baik' : 'Perlu Pembinaan'
    ];
  });

  autoTable(doc, {
    startY: dividerY + 4.5,
    head: [['No', 'Kategori', 'NUPTK / NIP', 'Nama Pegawai', 'Jabatan / Unit', 'Tepat Waktu', 'Terlambat', 'Izin', 'Sakit', 'Cuti', 'Total Hari', '% Hadir', 'Predikat']],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 7.5
    },
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      halign: 'center',
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 9 },
      1: { cellWidth: 18 },
      2: { cellWidth: 25 },
      3: { halign: 'left', cellWidth: 46 },
      4: { halign: 'left', cellWidth: 34 },
      5: { cellWidth: 18 },
      6: { cellWidth: 17 },
      7: { cellWidth: 13 },
      8: { cellWidth: 13 },
      9: { cellWidth: 13 },
      10: { cellWidth: 16 },
      11: { cellWidth: 16, fontStyle: 'bold' },
      12: { cellWidth: 26 }
    }
  });

  const finalY = Math.min((doc as any).lastAutoTable.finalY + 12, 166);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(55, 65, 81);
  doc.text('Mengetahui,', 30, finalY);
  doc.text(`Kepala Sekolah ${headerMeta.schoolName}`, 30, finalY + 5);

  doc.text(`${headerMeta.cityLabel}, ${new Date().toLocaleDateString('id-ID')}`, 200, finalY);
  doc.text(staffSignerTitle, 200, finalY + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(17, 24, 39);
  doc.text(doc.splitTextToSize(`( ${principalName} )`, 85), 30, finalY + 26);
  doc.text(doc.splitTextToSize(`( ${staffSignerName} )`, 85), 200, finalY + 26);

  doc.save(`Rekap_Presensi_${categoryLabel.replace(/[^a-zA-Z0-9]+/g, '_')}_Bulanan_${monthLabel.replace(/\s+/g, '_')}.pdf`);
};

const formatScoreText = (score: number) => {
  const labels: Record<number, string> = {
    5: 'Mumtaz (Istimewa)',
    4: 'Jayyid Jiddan (Sangat Baik)',
    3: 'Jayyid (Baik)',
    2: 'Maqbul (Cukup)',
    1: 'Perlu Bimbingan'
  };
  const label = labels[score] || 'Baik';
  return `${score} / 5 (${label})`;
};

export const exportHalaqohReportPDF = (
  student: Student,
  tahfidzAssessment?: HalaqohAssessment,
  iqroAssessment?: HalaqohAssessment,
  allStudentAssessments: HalaqohAssessment[] = [],
  signatureCtx?: ReportSignatureContext,
  options?: { download?: boolean }
): { blob: Blob; fileName: string } => {
  const headerMeta = getSchoolHeaderMeta(signatureCtx?.schoolProfile);
  const logoDataUrl = getCachedSchoolLogoPng(signatureCtx?.schoolProfile?.logoUrl);
  const mutabaahSigners = resolveMutabaahSigners({
    student,
    className: student.className,
    halaqohName: student.halaqohGroup,
    schoolProfile: signatureCtx?.schoolProfile,
    teachers: signatureCtx?.teachers,
    halaqohGroups: signatureCtx?.halaqohGroups,
    users: signatureCtx?.users,
    fallbackTeacherName: tahfidzAssessment?.teacherName || iqroAssessment?.teacherName
  });
  const {
    principalName,
    classTeacherName,
    halaqohMentorName: resolvedGroupMentor,
    halaqohShortGroupName: shortGroupName
  } = mutabaahSigners;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const isIqroItem = (item: HalaqohAssessment) =>
    item.category === 'Iqro' || item.type === 'Membaca Iqro' || item.type === 'Tilawati/Iqro';

  const tahfidzHistory = allStudentAssessments.filter((a) => !isIqroItem(a));
  const iqroHistory = allStudentAssessments.filter((a) => isIqroItem(a));
  const activeTahfidz = tahfidzAssessment || tahfidzHistory[0];
  const activeIqro = iqroAssessment || iqroHistory[0];

  const reportDate = activeTahfidz?.date || activeIqro?.date || new Date().toISOString().split('T')[0];

  // =========================================================================
  // LEMBAR 1: LAPORAN PENILAIAN TAHFIDZ AL-QUR'AN
  // =========================================================================
  doc.setDrawColor(5, 150, 105);
  doc.setLineWidth(1.8);
  doc.rect(10, 10, 190, 277);

  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(0.7);
  doc.rect(13, 13, 184, 271);

  drawPdfLogoBadge(doc, logoDataUrl, 18, 16, 18, [5, 150, 105]);

  const l1TitleSize = fitFontSizeForWidth(doc, headerMeta.schoolName.toUpperCase(), 146, 14, 10.5, 'bold');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(l1TitleSize);
  doc.setTextColor(5, 150, 105);
  doc.text(headerMeta.schoolName.toUpperCase(), 116.5, 22.5, { align: 'center' });

  const l1Sub = 'LEMBAR 1: LAPORAN MUTABAAH TAHFIDZ AL-QUR\'AN (HAFALAN)';
  const l1SubSize = fitFontSizeForWidth(doc, l1Sub, 146, 10.2, 8, 'bold');
  doc.setFontSize(l1SubSize);
  doc.setTextColor(180, 83, 9);
  doc.text(l1Sub, 116.5, 28.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(107, 114, 128);
  drawWrappedHeaderLines(doc, `${headerMeta.address} | Telp: ${headerMeta.phone}`, 116.5, 33.5, 146, 3.6, 2);

  doc.setDrawColor(209, 213, 219);
  doc.setLineWidth(0.4);
  doc.line(20, 39, 190, 39);

  // Student Info Card - Page 1
  doc.setFillColor(240, 253, 244);
  doc.roundedRect(20, 43, 170, 31, 3, 3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(5, 150, 105);
  doc.text('BIODATA SANTRI, GURU KELAS & PEMBIMBING HALAQOH', 25, 49.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(31, 41, 55);
  doc.text(`Nama Santri      : ${student.name}`, 25, 55.5);
  doc.text(`Kelas / Rombel   : ${student.className}`, 25, 61);
  doc.text(`Nomor Induk      : ${student.id} / ${student.nisn}`, 25, 66.5);
  doc.text(`Guru / Wali Kelas: ${classTeacherName}`, 25, 72);

  const tahfidzMentorName = resolvedGroupMentor || activeTahfidz?.teacherName || '-';
  doc.text(`Tanggal Evaluasi : ${activeTahfidz?.date || reportDate}`, 110, 55.5);
  doc.text(`Pengampu Halaqoh : ${tahfidzMentorName}`, 110, 61);
  doc.text(`Kelompok Halaqoh : ${shortGroupName}`, 110, 66.5);
  doc.text(`Kepala Sekolah   : ${principalName}`, 110, 72);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(17, 24, 39);
  doc.text('MATERI HAFALAN & ASPEK PENILAIAN TAHFIDZ:', 20, 80);

  const tahfidzRows = activeTahfidz
    ? [
        [
          'Surah & Ayat Disetorkan',
          activeTahfidz.surahOrJilid,
          activeTahfidz.type
        ],
        [
          '1. Kelancaran Hafalan (Tartil)',
          formatScoreText(activeTahfidz.kelancaranScore),
          'Kelancaran melafalkan ayat hafalan tanpa ragu & tidak terbata-bata'
        ],
        [
          '2. Makhorijul Huruf',
          formatScoreText(activeTahfidz.makhorijulHurufScore),
          'Ketepatan tempat keluarnya huruf hijaiyah (Halaq, Lisan, Syafatain)'
        ],
        [
          '3. Ahkam Tajwid',
          formatScoreText(activeTahfidz.ahkamTajwidScore),
          'Ketepatan hukum bacaan Mad, Ghunnah, Idgham, Ikhfa, & Qolqolah'
        ],
        [
          'Predikat Akhir Tahfidz',
          activeTahfidz.grade.toUpperCase(),
          activeTahfidz.passed ? 'TUNTAS & SIAP LANJUT SURAH BERIKUTNYA' : 'PERLU MUROJA\'AH ULANG'
        ]
      ]
    : [
        [
          'Status Penilaian Tahfidz',
          'Belum Ada Data',
          'Belum ada setoran Tahfidz yang dicatat untuk santri ini pada periode aktif'
        ]
      ];

  autoTable(doc, {
    startY: 84,
    head: [['Aspek Penilaian Tahfidz', 'Capaian Nilai', 'Standar Kompetensi & Keterangan']],
    body: tahfidzRows,
    theme: 'grid',
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5
    },
    styles: {
      fontSize: 8.3,
      cellPadding: 3,
      valign: 'middle'
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 52 },
      1: { cellWidth: 52, halign: 'center' },
      2: { cellWidth: 'auto' }
    }
  });

  let page1Y = (doc as any).lastAutoTable.finalY + 7;

  if (tahfidzHistory.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(5, 150, 105);
    doc.text('RIWAYAT SETORAN TAHFIDZ TERBARU:', 20, page1Y);

    autoTable(doc, {
      startY: page1Y + 3,
      head: [['Tanggal', 'Surah / Ayat', 'Jenis Setoran', 'Predikat']],
      body: tahfidzHistory.slice(0, 4).map((h) => [
        h.date,
        h.surahOrJilid,
        h.type,
        h.grade
      ]),
      theme: 'striped',
      headStyles: {
        fillColor: [16, 185, 129],
        textColor: [255, 255, 255],
        fontSize: 7.8
      },
      styles: {
        fontSize: 7.8,
        cellPadding: 2.2
      }
    });

    page1Y = (doc as any).lastAutoTable.finalY + 7;
  }

  // Catatan Guru Tahfidz Box
  doc.setFillColor(254, 243, 199);
  doc.roundedRect(20, page1Y, 170, 26, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(180, 83, 9);
  doc.text('CATATAN PEMBIMBING TAHFIDZ & SARAN MUROJA\'AH:', 25, page1Y + 6.5);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.3);
  doc.setTextColor(55, 65, 81);
  const tahfidzNoteText =
    activeTahfidz?.teacherNote ||
    'Ajak ananda mengulang hafalan surat pendek secara rutin sebelum tidur dan sesudah sholat subuh/maghrib.';
  doc.text(doc.splitTextToSize(tahfidzNoteText, 160), 25, page1Y + 13);

  // Signatures Page 1: Kepala Sekolah | Guru / Wali Kelas | Guru Pengampu Halaqoh | Wali Murid
  const sign1Y = Math.min(page1Y + 30, 236);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(55, 65, 81);

  doc.text('Mengetahui,', 18, sign1Y);
  doc.text('Kepala Sekolah,', 18, sign1Y + 4.2);

  doc.text('Guru / Wali Kelas,', 61, sign1Y);
  doc.text(student.className, 61, sign1Y + 4.2);

  doc.text('Pengampu Halaqoh,', 104, sign1Y);
  doc.text(shortGroupName, 104, sign1Y + 4.2);

  doc.text(`${headerMeta.cityLabel}, ${reportDate}`, 148, sign1Y);
  doc.text('Wali Murid,', 148, sign1Y + 4.2);

  // Verification seal inside Kepala Sekolah column
  doc.setDrawColor(5, 150, 105);
  doc.setLineWidth(0.35);
  doc.circle(32, sign1Y + 14, 6.8);
  doc.setFontSize(4.8);
  doc.setTextColor(5, 150, 105);
  doc.text('TK AL MISHBAH', 32, sign1Y + 13.3, { align: 'center' });
  doc.text('TERVERIFIKASI', 32, sign1Y + 15.8, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(17, 24, 39);
  doc.text(doc.splitTextToSize(`( ${principalName} )`, 41), 18, sign1Y + 24);
  doc.text(doc.splitTextToSize(`( ${classTeacherName} )`, 41), 61, sign1Y + 24);
  doc.text(doc.splitTextToSize(`( ${tahfidzMentorName} )`, 41), 104, sign1Y + 24);
  doc.text(doc.splitTextToSize(`( ${student.parentName} )`, 41), 148, sign1Y + 24);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(107, 114, 128);
  doc.text(`Lembar 1 dari 2 • Laporan Mutabaah Tahfidz Al-Qur'an ${headerMeta.schoolName}`, 105, 279, {
    align: 'center'
  });

  // =========================================================================
  // LEMBAR 2: LAPORAN PENILAIAN MEMBACA IQRO / TILAWATI
  // =========================================================================
  doc.addPage();

  doc.setDrawColor(180, 83, 9);
  doc.setLineWidth(1.8);
  doc.rect(10, 10, 190, 277);

  doc.setDrawColor(13, 148, 136);
  doc.setLineWidth(0.7);
  doc.rect(13, 13, 184, 271);

  drawPdfLogoBadge(doc, logoDataUrl, 18, 16, 18, [15, 118, 110]);

  const l2TitleSize = fitFontSizeForWidth(doc, headerMeta.schoolName.toUpperCase(), 146, 14, 10.5, 'bold');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(l2TitleSize);
  doc.setTextColor(15, 118, 110);
  doc.text(headerMeta.schoolName.toUpperCase(), 116.5, 22.5, { align: 'center' });

  const l2Sub = 'LEMBAR 2: LAPORAN MUTABAAH MEMBACA IQRO / TILAWATI';
  const l2SubSize = fitFontSizeForWidth(doc, l2Sub, 146, 10.2, 8, 'bold');
  doc.setFontSize(l2SubSize);
  doc.setTextColor(180, 83, 9);
  doc.text(l2Sub, 116.5, 28.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(107, 114, 128);
  drawWrappedHeaderLines(doc, `${headerMeta.address} | Telp: ${headerMeta.phone}`, 116.5, 33.5, 146, 3.6, 2);

  doc.setDrawColor(209, 213, 219);
  doc.setLineWidth(0.4);
  doc.line(20, 39, 190, 39);

  // Student Info Card - Page 2
  doc.setFillColor(255, 251, 235);
  doc.roundedRect(20, 43, 170, 31, 3, 3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(180, 83, 9);
  doc.text('BIODATA SANTRI, GURU KELAS & PEMBIMBING MEMBACA IQRO', 25, 49.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(31, 41, 55);
  doc.text(`Nama Santri      : ${student.name}`, 25, 55.5);
  doc.text(`Kelas / Rombel   : ${student.className}`, 25, 61);
  doc.text(`Nomor Induk      : ${student.id} / ${student.nisn}`, 25, 66.5);
  doc.text(`Guru / Wali Kelas: ${classTeacherName}`, 25, 72);

  const iqroMentorName = resolvedGroupMentor || activeIqro?.teacherName || '-';
  doc.text(`Tanggal Simak    : ${activeIqro?.date || reportDate}`, 110, 55.5);
  doc.text(`Pengampu Halaqoh : ${iqroMentorName}`, 110, 61);
  doc.text(`Kelompok Halaqoh : ${shortGroupName}`, 110, 66.5);
  doc.text(`Kepala Sekolah   : ${principalName}`, 110, 72);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(17, 24, 39);
  doc.text('CAPAIAN JILID & ASPEK PENILAIAN MEMBACA IQRO:', 20, 80);

  const iqroMaterialLabel = activeIqro
    ? activeIqro.iqroJilid && activeIqro.iqroPage
      ? `${activeIqro.iqroJilid} (${activeIqro.iqroPage})`
      : activeIqro.surahOrJilid
    : '-';

  const iqroRows = activeIqro
    ? [
        [
          'Jilid & Halaman Iqro',
          iqroMaterialLabel,
          'Target membaca klasikal & privat bersama pembimbing halaqoh'
        ],
        [
          '1. Pengenalan Huruf & Harakat',
          formatScoreText(activeIqro.kelancaranScore),
          'Ketepatan mengenal bentuk huruf hijaiyah serta tanda fathah, kasroh, dhommah'
        ],
        [
          '2. Kelancaran Sambung Kata',
          formatScoreText(activeIqro.makhorijulHurufScore),
          'Kemampuan membaca rangkaian huruf bersambung secara langsung tanpa mengeja'
        ],
        [
          '3. Panjang-Pendek & Makhraj Dasar',
          formatScoreText(activeIqro.ahkamTajwidScore),
          'Ketepatan membedakan bacaan pendek (1 harakat) & panjang (Mad 2 harakat)'
        ],
        [
          'Predikat Membaca Iqro',
          activeIqro.grade.toUpperCase(),
          activeIqro.passed ? 'NAIK / LANJUT KE HALAMAN BERIKUTNYA' : 'ULANGI HALAMAN UNTUK PENGUATAN'
        ]
      ]
    : [
        [
          'Status Penilaian Iqro',
          'Belum Ada Data',
          'Belum ada penilaian membaca Iqro yang dicatat untuk santri ini pada periode aktif'
        ]
      ];

  autoTable(doc, {
    startY: 84,
    head: [['Aspek Penilaian Membaca Iqro', 'Capaian Nilai', 'Standar Kompetensi & Keterangan']],
    body: iqroRows,
    theme: 'grid',
    headStyles: {
      fillColor: [180, 83, 9],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5
    },
    styles: {
      fontSize: 8.3,
      cellPadding: 3,
      valign: 'middle'
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 52 },
      1: { cellWidth: 52, halign: 'center' },
      2: { cellWidth: 'auto' }
    }
  });

  let page2Y = (doc as any).lastAutoTable.finalY + 7;

  if (iqroHistory.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(180, 83, 9);
    doc.text('RIWAYAT SIMAK BACAAN IQRO TERBARU:', 20, page2Y);

    autoTable(doc, {
      startY: page2Y + 3,
      head: [['Tanggal', 'Jilid & Halaman Iqro', 'Status Halaman', 'Predikat']],
      body: iqroHistory.slice(0, 4).map((h) => [
        h.date,
        h.iqroJilid && h.iqroPage ? `${h.iqroJilid} • ${h.iqroPage}` : h.surahOrJilid,
        h.passed ? 'Lanjut Halaman' : 'Ulang Halaman',
        h.grade
      ]),
      theme: 'striped',
      headStyles: {
        fillColor: [217, 119, 6],
        textColor: [255, 255, 255],
        fontSize: 7.8
      },
      styles: {
        fontSize: 7.8,
        cellPadding: 2.2
      }
    });

    page2Y = (doc as any).lastAutoTable.finalY + 7;
  }

  // Catatan Guru Iqro Box
  doc.setFillColor(240, 253, 250);
  doc.roundedRect(20, page2Y, 170, 26, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 118, 110);
  doc.text('CATATAN GURU IQRO & PANDUAN MENYIMAK DI RUMAH:', 25, page2Y + 6.5);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.3);
  doc.setTextColor(55, 65, 81);
  const iqroNoteText =
    activeIqro?.teacherNote ||
    'Latih ananda menunjuk setiap huruf pada buku Iqro selama 5-10 menit di rumah dengan suara tenang dan jelas.';
  doc.text(doc.splitTextToSize(iqroNoteText, 160), 25, page2Y + 13);

  const sign2Y = Math.min(page2Y + 30, 236);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(55, 65, 81);

  doc.text('Mengetahui,', 18, sign2Y);
  doc.text('Kepala Sekolah,', 18, sign2Y + 4.2);

  doc.text('Guru / Wali Kelas,', 61, sign2Y);
  doc.text(student.className, 61, sign2Y + 4.2);

  doc.text('Pengampu Halaqoh,', 104, sign2Y);
  doc.text(shortGroupName, 104, sign2Y + 4.2);

  doc.text(`${headerMeta.cityLabel}, ${reportDate}`, 148, sign2Y);
  doc.text('Wali Murid,', 148, sign2Y + 4.2);

  doc.setDrawColor(15, 118, 110);
  doc.setLineWidth(0.35);
  doc.circle(32, sign2Y + 14, 6.8);
  doc.setFontSize(4.8);
  doc.setTextColor(15, 118, 110);
  doc.text('TK AL MISHBAH', 32, sign2Y + 13.3, { align: 'center' });
  doc.text('TERVERIFIKASI', 32, sign2Y + 15.8, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(17, 24, 39);
  doc.text(doc.splitTextToSize(`( ${principalName} )`, 41), 18, sign2Y + 24);
  doc.text(doc.splitTextToSize(`( ${classTeacherName} )`, 41), 61, sign2Y + 24);
  doc.text(doc.splitTextToSize(`( ${iqroMentorName} )`, 41), 104, sign2Y + 24);
  doc.text(doc.splitTextToSize(`( ${student.parentName} )`, 41), 148, sign2Y + 24);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(107, 114, 128);
  doc.text(`Lembar 2 dari 2 • Laporan Mutabaah Membaca Iqro ${headerMeta.schoolName}`, 105, 279, {
    align: 'center'
  });

  const fileName = `Laporan_Halaqoh_2_Lembar_${student.name.replace(/\s+/g, '_')}_${reportDate}.pdf`;
  if (options?.download !== false) {
    doc.save(fileName);
  }
  return {
    blob: doc.output('blob'),
    fileName
  };
};

export const exportMutabaahRecapPDF = (params: {
  assessments: HalaqohAssessment[];
  students: Student[];
  focusedStudent?: Student;
  halaqohName?: string;
  className?: string;
  signatureCtx?: ReportSignatureContext;
  download?: boolean;
}): { blob: Blob; fileName: string } => {
  const { assessments, students, focusedStudent, halaqohName, className, signatureCtx, download = true } = params;
  const headerMeta = getSchoolHeaderMeta(signatureCtx?.schoolProfile);
  const logoDataUrl = getCachedSchoolLogoPng(signatureCtx?.schoolProfile?.logoUrl);
  const signers = resolveMutabaahSigners({
    student: focusedStudent,
    className: focusedStudent?.className || className,
    halaqohName: focusedStudent?.halaqohGroup || halaqohName,
    schoolProfile: signatureCtx?.schoolProfile,
    teachers: signatureCtx?.teachers,
    halaqohGroups: signatureCtx?.halaqohGroups,
    users: signatureCtx?.users
  });

  const targetAssessments = focusedStudent
    ? assessments.filter((a) => a.studentId === focusedStudent.id)
    : assessments;

  const isIqro = (item: HalaqohAssessment) =>
    item.category === 'Iqro' || item.type === 'Membaca Iqro' || item.type === 'Tilawati/Iqro';

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  const scopeText = focusedStudent
    ? `${focusedStudent.name} (${focusedStudent.className})`
    : halaqohName || className || 'Semua Kelas & Kelompok Halaqoh';

  const mutabaahDividerY = drawLandscapeAttendanceKopSurat(doc, logoDataUrl, {
    schoolName: headerMeta.schoolName,
    reportTitle: 'REKAPITULASI LAPORAN MUTABAAH HALAQOH',
    subtitle: `Cakupan: ${scopeText}  |  Kepala Sekolah: ${signers.principalName}  |  Guru Kelas: ${signers.classTeacherName}  |  Pengampu Halaqoh: ${signers.halaqohMentorName}`
  });

  const tableBody = targetAssessments.map((item, idx) => {
    const std = students.find((s) => s.id === item.studentId);
    const rowSigners = resolveMutabaahSigners({
      student: std,
      className: item.className,
      halaqohName: std?.halaqohGroup || halaqohName,
      schoolProfile: signatureCtx?.schoolProfile,
      teachers: signatureCtx?.teachers,
      halaqohGroups: signatureCtx?.halaqohGroups,
      users: signatureCtx?.users,
      fallbackTeacherName: item.teacherName
    });
    const material = isIqro(item)
      ? item.iqroJilid && item.iqroPage
        ? `${item.iqroJilid} • ${item.iqroPage}`
        : item.surahOrJilid
      : item.surahOrJilid;

    return [
      String(idx + 1),
      item.date,
      isIqro(item) ? 'Iqro' : 'Tahfidz',
      `${std?.name || item.studentName}\n(${std?.id || item.studentId} • ${std?.className || item.className})`,
      rowSigners.halaqohShortGroupName,
      rowSigners.classTeacherName,
      rowSigners.halaqohMentorName,
      `${material}\n(${item.type})`,
      `${item.kelancaranScore}/${item.makhorijulHurufScore}/${item.ahkamTajwidScore}`,
      `${item.grade}\n${item.passed ? 'Tuntas/Lanjut' : 'Ulang/Murojaah'}`
    ];
  });

  autoTable(doc, {
    startY: mutabaahDividerY + 4.5,
    head: [[
      'No',
      'Tanggal',
      'Jenis',
      'Santri & NIS',
      'Halaqoh',
      'Guru / Wali Kelas',
      'Pengampu Halaqoh',
      'Materi Setoran / Iqro',
      'Skor\n(1/2/3)',
      'Predikat & Status'
    ]],
    body:
      tableBody.length > 0
        ? tableBody
        : [['-', '-', '-', 'Belum ada data Mutabaah untuk filter ini', '-', '-', '-', '-', '-', '-']],
    theme: 'grid',
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'center'
    },
    styles: {
      fontSize: 7.2,
      cellPadding: 2,
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 20, halign: 'center' },
      2: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 36 },
      4: { cellWidth: 26 },
      5: { cellWidth: 34 },
      6: { cellWidth: 34 },
      7: { cellWidth: 48 },
      8: { cellWidth: 16, halign: 'center' },
      9: { cellWidth: 'auto', halign: 'center' }
    }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 10;
  const signY = finalY > 158 ? (doc.addPage(), 25) : finalY;
  const todayLabel = new Date().toLocaleDateString('id-ID');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(31, 41, 55);

  doc.text('Mengetahui,', 24, signY);
  doc.text(`Kepala Sekolah ${headerMeta.schoolName}`, 24, signY + 4.5);

  doc.text('Diperiksa Oleh,', 118, signY);
  doc.text(signers.classTeacherTitle, 118, signY + 4.5);

  doc.text(`${headerMeta.cityLabel}, ${todayLabel}`, 212, signY);
  doc.text(`Guru Pengampu ${signers.halaqohShortGroupName}`, 212, signY + 4.5);

  doc.setFont('helvetica', 'bold');
  doc.text(`( ${signers.principalName} )`, 24, signY + 24);
  doc.text(`( ${signers.classTeacherName} )`, 118, signY + 24);
  doc.text(`( ${signers.halaqohMentorName} )`, 212, signY + 24);

  if (signers.allMentorsSummary) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.2);
    doc.setTextColor(75, 85, 99);
    doc.text(doc.splitTextToSize(signers.allMentorsSummary, 250), 24, Math.min(signY + 32, 200));
  }

  const safeSlug = focusedStudent
    ? focusedStudent.name.replace(/\s+/g, '_')
    : (halaqohName || className || 'Semua_Santri').replace(/[^a-zA-Z0-9]+/g, '_');
  const fileName = `Rekap_Mutabaah_Halaqoh_${safeSlug}_${new Date().toISOString().split('T')[0]}.pdf`;
  if (download) {
    doc.save(fileName);
  }
  return {
    blob: doc.output('blob'),
    fileName
  };
};

export const exportSppReceiptPDF = async (
  invoice: SppInvoice,
  student: Student,
  schoolProfile?: Partial<SchoolProfile>
) => {
  const headerMeta = getSchoolHeaderMeta(schoolProfile);
  const logoDataUrl = await loadSchoolLogoPngDataUrl(schoolProfile?.logoUrl);
  const isSppPayment =
    invoice.paymentGroup === 'spp' ||
    (!invoice.paymentGroup && invoice.category.toLowerCase().includes('spp'));
  const isPaid = invoice.status === 'LUNAS';

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a5' // compact receipt
  });

  // Border & Header
  doc.setFillColor(5, 150, 105);
  doc.rect(0, 0, 148, 6, 'F');

  drawPdfLogoBadge(doc, logoDataUrl, 10, 9, 16, [5, 150, 105]);

  const sppTitleSize = fitFontSizeForWidth(doc, headerMeta.schoolName.toUpperCase(), 106, 12.5, 9.5, 'bold');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(sppTitleSize);
  doc.setTextColor(5, 150, 105);
  doc.text(headerMeta.schoolName.toUpperCase(), 84.5, 15, { align: 'center' });

  doc.setFontSize(7.8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(75, 85, 99);
  doc.text(
    isSppPayment
      ? 'KUITANSI PEMBAYARAN RESMI SPP BULANAN'
      : 'KUITANSI PEMBAYARAN KEGIATAN & ADMINISTRASI',
    84.5,
    19.8,
    { align: 'center' }
  );
  doc.setFontSize(7.2);
  drawWrappedHeaderLines(
    doc,
    `${headerMeta.address} | Telp: ${headerMeta.phone.split('/')[0].trim()}`,
    84.5,
    24.0,
    106,
    3.2,
    2
  );

  doc.setDrawColor(209, 213, 219);
  doc.setLineWidth(0.4);
  doc.line(10, 28.5, 138, 28.5);

  // Invoice Details
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(31, 41, 55);

  doc.text(`No. Kuitansi  : ${invoice.id}`, 12, 36);
  doc.text(
    isPaid
      ? `Tgl Bayar     : ${invoice.paidDate || new Date().toLocaleString('id-ID')}`
      : `Jatuh Tempo   : ${invoice.dueDate || '-'}`,
    12,
    42
  );
  doc.text(
    `Metode        : ${invoice.paymentMethod || (isPaid ? 'Tunai / Kas Sekolah' : 'Belum Dibayar')}`,
    12,
    48
  );

  doc.text(`Santri  : ${student.name}`, 80, 36);
  doc.text(`Kelas   : ${student.className}`, 80, 42);
  doc.text(`Wali    : ${student.parentName}`, 80, 48);

  const descriptionText = invoice.description?.trim()
    ? `${invoice.category}\nKet: ${invoice.description.trim()}`
    : invoice.category;

  // Items Table
  autoTable(doc, {
    startY: 54,
    head: [['Deskripsi Pembayaran', isSppPayment ? 'Bulan/Periode' : 'Periode/Waktu', 'Jumlah']],
    body: [
      [
        descriptionText,
        invoice.monthYear,
        `Rp ${invoice.amount.toLocaleString('id-ID')}`
      ]
    ],
    theme: 'grid',
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 3
    },
    columnStyles: {
      0: { cellWidth: 62 },
      1: { cellWidth: 33, halign: 'center' },
      2: { cellWidth: 'auto', halign: 'right', fontStyle: 'bold' }
    }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 8;

  // Status Badge
  if (isPaid) {
    doc.setFillColor(220, 252, 231);
    doc.roundedRect(12, finalY, 124, 18, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(5, 150, 105);
    doc.text('STATUS: LUNAS - TERVERIFIKASI SISTEM', 74, finalY + 8, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(75, 85, 99);
    doc.text(
      `Ref ID: ${invoice.transactionRef || 'AUTOPAY-' + invoice.id} | Sah tanpa tanda tangan basah`,
      74,
      finalY + 14,
      { align: 'center' }
    );
  } else {
    doc.setFillColor(254, 243, 199);
    doc.roundedRect(12, finalY, 124, 18, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(180, 83, 9);
    doc.text(`STATUS: ${invoice.status}`, 74, finalY + 8, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 53, 15);
    doc.text(
      `Jatuh Tempo: ${invoice.dueDate || '-'} | No. Tagihan: ${invoice.id}`,
      74,
      finalY + 14,
      { align: 'center' }
    );
  }

  // Footer notes
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.4);
  doc.setTextColor(156, 163, 175);
  drawWrappedHeaderLines(
    doc,
    `Terima kasih atas partisipasi dan amanah Ayah/Bunda dalam mendukung pendidikan ananda di ${headerMeta.schoolName}.`,
    74,
    finalY + 27,
    124,
    3.5,
    2
  );

  const prefix = isSppPayment ? 'Kuitansi_SPP' : 'Kuitansi_Kegiatan';
  const safeStudent = student.name.replace(/\s+/g, '_');
  const safeCategory = isSppPayment
    ? invoice.monthYear.replace(/\s+/g, '_')
    : `${invoice.category.replace(/[^a-zA-Z0-9]+/g, '_')}_${invoice.monthYear.replace(/\s+/g, '_')}`;
  doc.save(`${prefix}_${safeStudent}_${safeCategory}.pdf`);
};

const savePdfReliably = (doc: jsPDF, filename: string) => {
  try {
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch {
    doc.save(filename);
  }
};

const loadImageToPngDataUrl = async (
  src?: string,
  fallbackInitials?: string
): Promise<string | null> => {
  const renderInitialsAvatar = (initials: string): string | null => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 240;
      canvas.height = 300;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ecfdf5';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#a7f3d0';
      ctx.beginPath();
      ctx.arc(120, 115, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(120, 275, 95, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#065f46';
      ctx.font = 'bold 68px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initials, canvas.width / 2, 120);
      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  };

  if (!src) {
    return fallbackInitials ? renderInitialsAvatar(fallbackInitials) : null;
  }

  if (src.startsWith('data:image/png')) return src;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => {
      resolve(fallbackInitials ? renderInitialsAvatar(fallbackInitials) : null);
    }, 3500);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 300;
        canvas.height = img.naturalHeight || 300;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(fallbackInitials ? renderInitialsAvatar(fallbackInitials) : null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(fallbackInitials ? renderInitialsAvatar(fallbackInitials) : null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(fallbackInitials ? renderInitialsAvatar(fallbackInitials) : null);
    };

    img.src = src;
  });
};

const getStudentInitials = (name: string): string => {
  const parts = (name || 'AM').trim().split(/\s+/);
  return parts.length >= 2
    ? `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase()
    : (parts[0]?.slice(0, 2) || 'AM').toUpperCase();
};

export const exportStudentIdCardPDF = async (
  student: Student,
  options: {
    orientation: 'portrait' | 'landscape';
    schoolProfile?: Partial<SchoolProfile>;
    displayMode?: 'qr_and_barcode' | 'qr_only' | 'barcode_only';
  }
): Promise<void> => {
  const { orientation, schoolProfile, displayMode = 'qr_and_barcode' } = options;
  const headerMeta = getSchoolHeaderMeta(schoolProfile);
  const logoSrc = schoolProfile?.logoUrl || SCHOOL_ASSETS.logo;
  const qrPayload = student.barcode || student.id;

  const [logoDataUrl, photoDataUrl, qrDataUrl] = await Promise.all([
    loadSchoolLogoPngDataUrl(logoSrc),
    loadImageToPngDataUrl(student.photoUrl, getStudentInitials(student.name)),
    QRCode.toDataURL(qrPayload, {
      width: 220,
      margin: 1,
      color: { dark: '#064e3b', light: '#ffffff' },
      errorCorrectionLevel: 'M'
    }).catch(() => '')
  ]);

  if (orientation === 'landscape') {
    // Landscape Student Card PDF: 120mm x 76mm (crisp ID Card proportion, 1 child per PDF)
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: [120, 76]
    });

    // Soft green-tinted card surface
    doc.setFillColor(240, 253, 244); // emerald-50
    doc.rect(0, 0, 120, 76, 'F');

    // Subtle decorative watermark circles on right background
    doc.setFillColor(220, 252, 231); // emerald-100
    doc.circle(108, 60, 24, 'F');
    doc.setFillColor(209, 250, 229);
    doc.circle(12, 68, 16, 'F');

    // Top Green Header Banner
    doc.setFillColor(6, 95, 70); // emerald-800
    doc.rect(0, 0, 120, 17, 'F');
    doc.setFillColor(16, 185, 129); // emerald-500 accent line
    doc.rect(0, 17, 120, 1.3, 'F');

    // Al Mishbah Logo inside white circular badge
    doc.setFillColor(255, 255, 255);
    doc.circle(10.5, 8.5, 6.2, 'F');
    doc.setDrawColor(167, 243, 208);
    doc.setLineWidth(0.4);
    doc.circle(10.5, 8.5, 6.2, 'S');
    if (logoDataUrl) {
      doc.addImage(logoDataUrl, 'PNG', 5.2, 3.2, 10.6, 10.6);
    }

    // School Header Text
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(255, 255, 255);
    doc.text(headerMeta.schoolName.toUpperCase(), 19, 7.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(167, 243, 208); // emerald-200
    doc.text('KARTU TANDA IDENTITAS SISWA', 19, 12.2);

    // Class Badge Top Right
    doc.setFillColor(4, 120, 87);
    doc.roundedRect(94, 4.5, 22, 7.5, 1.8, 1.8, 'F');
    doc.setDrawColor(167, 243, 208);
    doc.setLineWidth(0.3);
    doc.roundedRect(94, 4.5, 22, 7.5, 1.8, 1.8, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(255, 255, 255);
    doc.text(student.className.toUpperCase(), 105, 9.4, { align: 'center' });

    // Student Photo Frame (Left)
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(5, 21, 25, 32, 2, 2, 'F');
    if (photoDataUrl) {
      doc.addImage(photoDataUrl, 'PNG', 5.6, 21.6, 23.8, 30.8);
    }
    doc.setDrawColor(5, 150, 105);
    doc.setLineWidth(0.6);
    doc.roundedRect(5, 21, 25, 32, 2, 2, 'S');

    // Center Student Details (Name, Nomor Induk, Alamat — NO Parent Name!)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.6);
    doc.setTextColor(4, 120, 87);
    doc.text('NAMA LENGKAP SISWA', 33.5, 23.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(6, 78, 59); // emerald-900
    const nameLines = doc.splitTextToSize(student.name.toUpperCase(), 56).slice(0, 2);
    doc.text(nameLines, 33.5, 27.8);

    const afterNameY = nameLines.length > 1 ? 35.5 : 32.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(4, 120, 87);
    doc.text('NOMOR INDUK', 33.5, afterNameY);

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(17, 24, 39);
    doc.text(`${student.nisn}`, 33.5, afterNameY + 3.8);

    const addressTitleY = afterNameY + 8.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(4, 120, 87);
    doc.text('ALAMAT', 33.5, addressTitleY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.7);
    doc.setTextColor(31, 41, 55);
    const addrLines = doc.splitTextToSize(student.address || '-', 55).slice(0, 3);
    doc.text(addrLines, 33.5, addressTitleY + 3.5);

    // Right QR & Barcode Box
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(92, 21, 23, 35, 2, 2, 'F');
    doc.setDrawColor(167, 243, 208);
    doc.setLineWidth(0.4);
    doc.roundedRect(92, 21, 23, 35, 2, 2, 'S');

    if (displayMode !== 'barcode_only' && qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', 93.8, 22.5, 19.4, 19.4);
    } else {
      // Compact 1D bars preview inside box
      doc.setFillColor(15, 23, 42);
      for (let i = 0; i < 18; i++) {
        const barW = i % 3 === 0 ? 0.7 : 0.35;
        doc.rect(94.5 + i * 1.0, 25, barW, 13, 'F');
      }
    }

    // Mini 1D Barcode bars & code under QR
    if (displayMode === 'qr_and_barcode' || displayMode === 'barcode_only') {
      doc.setFillColor(15, 23, 42);
      for (let i = 0; i < 16; i++) {
        const w = i % 4 === 0 ? 0.65 : 0.32;
        doc.rect(95 + i * 1.05, 43.2, w, 4.5, 'F');
      }
    }
    doc.setFont('courier', 'bold');
    doc.setFontSize(5.2);
    doc.setTextColor(6, 95, 70);
    doc.text(student.barcode || student.id, 103.5, 51.2, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.6);
    doc.text('SCAN PRESENSI', 103.5, 54.2, { align: 'center' });

    // Footer Strip
    doc.setFillColor(6, 78, 59); // emerald-900
    doc.rect(0, 68, 120, 8, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.3);
    doc.setTextColor(209, 250, 229);
    doc.text(headerMeta.address, 5, 73);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(252, 211, 77);
    doc.text('AL MISHBAH • TERVERIFIKASI', 115, 73, { align: 'right' });

    // Clean Green Border
    doc.setDrawColor(6, 95, 70);
    doc.setLineWidth(1.0);
    doc.rect(0.5, 0.5, 119, 75, 'S');

    const safeStudentSlug = `${student.id}_${student.name.trim().replace(/[^a-zA-Z0-9]+/g, '_')}`;
    savePdfReliably(doc, `Kartu_Siswa_Landscape_${safeStudentSlug}.pdf`);
    return;
  }

  // Portrait Student Card PDF: 76mm x 120mm (crisp ID Card / Lanyard proportion, 1 child per PDF)
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [76, 120]
  });

  // Card Background (Soft Emerald Mint)
  doc.setFillColor(240, 253, 244); // emerald-50
  doc.rect(0, 0, 76, 120, 'F');

  // Subtle decorative circles
  doc.setFillColor(220, 252, 231);
  doc.circle(68, 100, 18, 'F');
  doc.circle(8, 35, 12, 'F');

  // Lanyard punch hole strip
  doc.setFillColor(6, 78, 59); // emerald-900
  doc.rect(0, 0, 76, 4.5, 'F');
  doc.setFillColor(226, 232, 240);
  doc.roundedRect(31, 1.5, 14, 1.5, 0.7, 0.7, 'F');

  // Header Banner with Logo Al Mishbah
  doc.setFillColor(6, 95, 70); // emerald-800
  doc.rect(0, 4.5, 76, 17, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(0, 21.5, 76, 1.2, 'F');

  doc.setFillColor(255, 255, 255);
  doc.circle(11.5, 13, 6.2, 'F');
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.35);
  doc.circle(11.5, 13, 6.2, 'S');
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 6.2, 7.7, 10.6, 10.6);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(255, 255, 255);
  doc.text(headerMeta.schoolName.toUpperCase(), 20, 11.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.0);
  doc.setTextColor(167, 243, 208);
  doc.text('KARTU TANDA IDENTITAS SISWA', 20, 15.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.2);
  doc.setTextColor(209, 250, 229);
  doc.text(headerMeta.npsn, 20, 18.8);

  // Student Photo Centered
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(24, 25.5, 28, 33, 2.5, 2.5, 'F');
  if (photoDataUrl) {
    doc.addImage(photoDataUrl, 'PNG', 24.7, 26.2, 26.6, 31.6);
  }
  doc.setDrawColor(5, 150, 105);
  doc.setLineWidth(0.7);
  doc.roundedRect(24, 25.5, 28, 33, 2.5, 2.5, 'S');

  // Student Name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(6, 78, 59);
  const pNameLines = doc.splitTextToSize(student.name.toUpperCase(), 66).slice(0, 2);
  doc.text(pNameLines, 38, 63.5, { align: 'center' });

  const pillY = pNameLines.length > 1 ? 71 : 67.2;

  // Class & Nomor Induk Highlight Box (Green)
  doc.setFillColor(209, 250, 229); // emerald-100
  doc.roundedRect(8, pillY, 60, 8.2, 1.8, 1.8, 'F');
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.3);
  doc.roundedRect(8, pillY, 60, 8.2, 1.8, 1.8, 'S');

  doc.setFont('courier', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(6, 78, 59);
  doc.text(`${student.className}`, 38, pillY + 3.6, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.8);
  doc.setTextColor(4, 120, 87);
  doc.text(`Nomor Induk: ${student.nisn}`, 38, pillY + 6.9, { align: 'center' });

  // Alamat Box (NO Parent Name!)
  const addrBoxY = pillY + 10.2;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(8, addrBoxY, 60, 12.8, 1.8, 1.8, 'F');
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.3);
  doc.roundedRect(8, addrBoxY, 60, 12.8, 1.8, 1.8, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.5);
  doc.setTextColor(4, 120, 87);
  doc.text('ALAMAT SISWA', 38, addrBoxY + 3.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(31, 41, 55);
  const pAddrLines = doc.splitTextToSize(student.address || '-', 55).slice(0, 2);
  doc.text(pAddrLines, 38, addrBoxY + 7.2, { align: 'center' });

  // QR Code & Barcode Section
  const qrBoxY = addrBoxY + 14.5;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(17, qrBoxY, 42, 19.5, 2, 2, 'F');
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.35);
  doc.roundedRect(17, qrBoxY, 42, 19.5, 2, 2, 'S');

  if (displayMode !== 'barcode_only' && qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', 19, qrBoxY + 1.5, 16.5, 16.5);
    doc.setFont('courier', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(6, 78, 59);
    doc.text(student.barcode || student.id, 46.5, qrBoxY + 7.5, { align: 'center' });

    doc.setFillColor(15, 23, 42);
    for (let i = 0; i < 14; i++) {
      const w = i % 3 === 0 ? 0.65 : 0.35;
      doc.rect(37.5 + i * 1.3, qrBoxY + 9.2, w, 5, 'F');
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.8);
    doc.setTextColor(4, 120, 87);
    doc.text('SCAN PRESENSI', 46.5, qrBoxY + 17.2, { align: 'center' });
  } else {
    doc.setFillColor(15, 23, 42);
    for (let i = 0; i < 24; i++) {
      const w = i % 3 === 0 ? 0.85 : 0.4;
      doc.rect(20 + i * 1.5, qrBoxY + 3, w, 10, 'F');
    }
    doc.setFont('courier', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(6, 78, 59);
    doc.text(`* ${student.barcode || student.id} *`, 38, qrBoxY + 16.8, { align: 'center' });
  }

  // Bottom Green Footer
  doc.setFillColor(6, 95, 70);
  doc.rect(0, 113, 76, 7, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.0);
  doc.setTextColor(209, 250, 229);
  doc.text(`Telp: ${headerMeta.phone.split('/')[0].trim()}`, 4, 117.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.3);
  doc.setTextColor(252, 211, 77);
  doc.text('GENERASI QUR\'ANI', 72, 117.5, { align: 'right' });

  // Card Green Border
  doc.setDrawColor(6, 95, 70);
  doc.setLineWidth(1.0);
  doc.rect(0.5, 0.5, 75, 119, 'S');

  const safeStudentSlug = `${student.id}_${student.name.trim().replace(/[^a-zA-Z0-9]+/g, '_')}`;
  savePdfReliably(doc, `Kartu_Siswa_Portrait_${safeStudentSlug}.pdf`);
};

