import { StudentAttendanceRecord, TeacherAttendanceRecord, Student, Teacher, Staff, HalaqohAssessment } from '../types';
import {
  ReportSignatureContext,
  getSchoolHeaderMeta,
  resolvePrincipalName,
  resolveStudentAttendanceSigner,
  resolvePersonnelAttendanceSigner,
  resolveMutabaahSigners
} from '../utils/reportSignatures';

const buildExcelSignatureFooter = (params: {
  cityDateLabel: string;
  schoolName: string;
  principalName: string;
  rightTitle: string;
  rightSignerName: string;
  extraNote?: string;
}): string => {
  const { cityDateLabel, schoolName, principalName, rightTitle, rightSignerName, extraNote } = params;
  return (
    `\n\nMengetahui;;;;;;${cityDateLabel}\n` +
    `Kepala Sekolah ${schoolName};;;;;;${rightTitle}\n\n\n` +
    `( ${principalName} );;;;;;( ${rightSignerName} )\n` +
    (extraNote ? `\n"${extraNote}"\n` : '')
  );
};

export const exportDailyAttendanceExcel = (
  date: string,
  className: string,
  records: StudentAttendanceRecord[],
  students: Student[],
  signatureCtx?: ReportSignatureContext
) => {
  const headerMeta = getSchoolHeaderMeta(signatureCtx?.schoolProfile);
  const principalName = resolvePrincipalName(signatureCtx);
  const { signerName, signerTitle, halaqohMentorSummary } = resolveStudentAttendanceSigner(
    signatureCtx,
    className,
    students
  );

  const headers = [
    'No',
    'ID Siswa',
    'Nama Santri',
    'Kelas',
    'Tanggal',
    'Jam Presensi',
    'Status Kehadiran',
    'Metode Presensi',
    'Keterangan',
    'Jarak Lokasi (Meter)',
    'Status Geofence'
  ];

  const rows = records.map((rec, index) => {
    return [
      index + 1,
      `"${rec.studentId}"`,
      `"${rec.studentName}"`,
      `"${rec.className}"`,
      `"${rec.date}"`,
      `"${rec.time}"`,
      `"${rec.status}"`,
      `"${rec.method}"`,
      `"${rec.notes || '-'}"`,
      rec.location?.distanceMeters ?? '-',
      rec.location?.inRadius ? 'Di Dalam Sekolah' : 'Di Luar Sekolah'
    ];
  });

  const footer = buildExcelSignatureFooter({
    cityDateLabel: `${headerMeta.cityLabel}, ${date}`,
    schoolName: headerMeta.schoolName,
    principalName,
    rightTitle: signerTitle,
    rightSignerName: signerName,
    extraNote: halaqohMentorSummary
  });

  const csvContent =
    '\uFEFF' + // UTF-8 BOM for Microsoft Excel compatibility
    `LAPORAN PRESENSI HARIAN ${headerMeta.schoolName.toUpperCase()}\n` +
    `Tanggal: ${date} | Kelas / Halaqoh: ${signatureCtx?.halaqohName || className || 'Semua Kelas'}\n\n` +
    [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\n') +
    footer;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Presensi_TK_Al_Mishbah_${date}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

export const exportMonthlyAttendanceExcel = (
  monthYear: string,
  className: string,
  students: Student[],
  records: StudentAttendanceRecord[],
  signatureCtx?: ReportSignatureContext
) => {
  const headerMeta = getSchoolHeaderMeta(signatureCtx?.schoolProfile);
  const principalName = resolvePrincipalName(signatureCtx);
  const { signerName, signerTitle, halaqohMentorSummary } = resolveStudentAttendanceSigner(
    signatureCtx,
    className,
    students
  );

  const headers = [
    'No',
    'NIS Santri',
    'Nama Santri',
    'Kelas',
    'Total Hadir',
    'Total Terlambat',
    'Total Izin',
    'Total Sakit',
    'Total Alpa',
    'Persentase Kehadiran (%)',
    'Kualifikasi'
  ];

  const rows = students.map((std, idx) => {
    const studentRecords = records.filter((r) => r.studentId === std.id);
    const hadir = studentRecords.filter((r) => r.status === 'Hadir').length;
    const terlambat = studentRecords.filter((r) => r.status === 'Terlambat').length;
    const izin = studentRecords.filter((r) => r.status === 'Izin').length;
    const sakit = studentRecords.filter((r) => r.status === 'Sakit').length;
    const alpa = studentRecords.filter((r) => r.status === 'Alpa').length;
    const totalDay = Math.max(studentRecords.length, 20);
    const percentage = Math.round(((hadir + terlambat) / (totalDay || 1)) * 100);

    return [
      idx + 1,
      `"${std.id}"`,
      `"${std.name}"`,
      `"${std.className}"`,
      hadir,
      terlambat,
      izin,
      sakit,
      alpa,
      `${Math.min(100, percentage)}%`,
      percentage >= 90 ? '"Sangat Baik"' : percentage >= 75 ? '"Cukup Baik"' : '"Perlu Perhatian"'
    ];
  });

  const footer = buildExcelSignatureFooter({
    cityDateLabel: `${headerMeta.cityLabel}, ${new Date().toLocaleDateString('id-ID')}`,
    schoolName: headerMeta.schoolName,
    principalName,
    rightTitle: signerTitle,
    rightSignerName: signerName,
    extraNote: halaqohMentorSummary
  });

  const csvContent =
    '\uFEFF' +
    `REKAPITULASI PRESENSI BULANAN ${headerMeta.schoolName.toUpperCase()}\n` +
    `Bulan: ${monthYear} | Kelas / Halaqoh: ${signatureCtx?.halaqohName || className || 'Semua Kelas'}\n\n` +
    [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\n') +
    footer;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Rekap_Bulanan_TK_Al_Mishbah_${monthYear.replace(/\s+/g, '_')}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

export const exportDailyTeacherAttendanceExcel = (
  date: string,
  records: TeacherAttendanceRecord[],
  teachers: Teacher[],
  staffList: Staff[] = [],
  categoryLabel = 'Guru & Karyawan',
  signatureCtx?: ReportSignatureContext
) => {
  const headerMeta = getSchoolHeaderMeta(signatureCtx?.schoolProfile);
  const principalName = resolvePrincipalName({
    ...signatureCtx,
    teachers: signatureCtx?.teachers || teachers
  });
  const { signerName: staffSignerName, signerTitle: staffSignerTitle } = resolvePersonnelAttendanceSigner({
    ...signatureCtx,
    staff: signatureCtx?.staff?.length ? signatureCtx.staff : staffList
  });

  const headers = [
    'No',
    'Kategori',
    'NUPTK / NIP',
    'Nama Pegawai',
    'Jabatan / Unit Kerja',
    'Tanggal',
    'Jam Masuk',
    'Jam Keluar',
    'Status Kehadiran',
    'Jarak GPS (Meter)',
    'Status Radius',
    'Keterangan'
  ];

  const personnel = [
    ...teachers.map((t) => ({
      id: t.id,
      category: 'Guru',
      code: t.nuptk || t.id,
      name: t.name,
      roleLabel: t.assignedDuty || t.position
    })),
    ...staffList.map((s) => ({
      id: s.id,
      category: 'Karyawan',
      code: s.nip || s.id,
      name: s.name,
      roleLabel: `${s.position} (${s.department})`
    }))
  ];

  const dayRecords = records.filter((r) => r.date === date);
  const rows = personnel.map((person, idx) => {
    const rec = dayRecords.find((r) => r.teacherId === person.id);
    return [
      idx + 1,
      `"${person.category}"`,
      `"${person.code}"`,
      `"${person.name}"`,
      `"${person.roleLabel}"`,
      `"${date}"`,
      `"${rec ? rec.time : '-'}"`,
      `"${rec?.checkOutTime ? rec.checkOutTime : '-'}"`,
      `"${rec ? rec.status : 'Belum Presensi'}"`,
      rec?.location?.distanceMeters ?? '-',
      rec?.location ? (rec.location.inRadius ? 'Dalam Radius Sekolah' : 'Di Luar Radius') : '-',
      `"${rec?.notes || '-'}"`
    ];
  });

  const footer = buildExcelSignatureFooter({
    cityDateLabel: `${headerMeta.cityLabel}, ${date}`,
    schoolName: headerMeta.schoolName,
    principalName,
    rightTitle: staffSignerTitle,
    rightSignerName: staffSignerName
  });

  const csvContent =
    '\uFEFF' +
    `LAPORAN PRESENSI HARIAN ${categoryLabel.toUpperCase()} ${headerMeta.schoolName.toUpperCase()}\n` +
    `Tanggal: ${date} | Total Pegawai: ${personnel.length}\n\n` +
    [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\n') +
    footer;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Presensi_${categoryLabel.replace(/[^a-zA-Z0-9]+/g, '_')}_Harian_${date}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

export const exportMonthlyTeacherAttendanceExcel = (
  monthLabel: string,
  yearMonthKey: string,
  teachers: Teacher[],
  records: TeacherAttendanceRecord[],
  staffList: Staff[] = [],
  categoryLabel = 'Guru & Karyawan',
  signatureCtx?: ReportSignatureContext
) => {
  const headerMeta = getSchoolHeaderMeta(signatureCtx?.schoolProfile);
  const principalName = resolvePrincipalName({
    ...signatureCtx,
    teachers: signatureCtx?.teachers || teachers
  });
  const { signerName: staffSignerName, signerTitle: staffSignerTitle } = resolvePersonnelAttendanceSigner({
    ...signatureCtx,
    staff: signatureCtx?.staff?.length ? signatureCtx.staff : staffList
  });

  const headers = [
    'No',
    'Kategori',
    'NUPTK / NIP',
    'Nama Pegawai',
    'Jabatan / Unit Kerja',
    'Tepat Waktu',
    'Terlambat',
    'Izin',
    'Sakit',
    'Cuti',
    'Total Hari Tercatat',
    'Persentase Kehadiran (%)',
    'Predikat'
  ];

  const personnel = [
    ...teachers.map((t) => ({
      id: t.id,
      category: 'Guru',
      code: t.nuptk || t.id,
      name: t.name,
      roleLabel: t.assignedDuty || t.position
    })),
    ...staffList.map((s) => ({
      id: s.id,
      category: 'Karyawan',
      code: s.nip || s.id,
      name: s.name,
      roleLabel: `${s.position} (${s.department})`
    }))
  ];

  const monthRecords = yearMonthKey
    ? records.filter((r) => r.date.startsWith(yearMonthKey))
    : records;
  const personnelIds = new Set(personnel.map((p) => p.id));
  const filteredMonthRecords = monthRecords.filter((r) => personnelIds.has(r.teacherId));
  const activeDatesCount = new Set(filteredMonthRecords.map((r) => r.date)).size;

  const rows = personnel.map((person, idx) => {
    const pRecs = filteredMonthRecords.filter((r) => r.teacherId === person.id);
    const tepatWaktu = pRecs.filter((r) => r.status === 'Hadir Tepat Waktu').length;
    const terlambat = pRecs.filter((r) => r.status === 'Terlambat').length;
    const izin = pRecs.filter((r) => r.status === 'Izin').length;
    const sakit = pRecs.filter((r) => r.status === 'Sakit').length;
    const cuti = pRecs.filter((r) => r.status === 'Cuti').length;
    const denominator = Math.max(activeDatesCount, pRecs.length, 1);
    const pct = Math.min(100, Math.round(((tepatWaktu + terlambat) / denominator) * 100));

    return [
      idx + 1,
      `"${person.category}"`,
      `"${person.code}"`,
      `"${person.name}"`,
      `"${person.roleLabel}"`,
      tepatWaktu,
      terlambat,
      izin,
      sakit,
      cuti,
      pRecs.length,
      `${pct}%`,
      pct >= 90 ? '"Teladan"' : pct >= 75 ? '"Baik"' : '"Perlu Pembinaan"'
    ];
  });

  const footer = buildExcelSignatureFooter({
    cityDateLabel: `${headerMeta.cityLabel}, ${new Date().toLocaleDateString('id-ID')}`,
    schoolName: headerMeta.schoolName,
    principalName,
    rightTitle: staffSignerTitle,
    rightSignerName: staffSignerName
  });

  const csvContent =
    '\uFEFF' +
    `REKAPITULASI PRESENSI BULANAN ${categoryLabel.toUpperCase()} ${headerMeta.schoolName.toUpperCase()}\n` +
    `Periode: ${monthLabel} | Hari Efektif Tercatat: ${activeDatesCount}\n\n` +
    [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\n') +
    footer;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Rekap_Presensi_${categoryLabel.replace(/[^a-zA-Z0-9]+/g, '_')}_Bulanan_${monthLabel.replace(/\s+/g, '_')}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

export const exportMutabaahExcel = (params: {
  assessments: HalaqohAssessment[];
  students: Student[];
  focusedStudent?: Student;
  halaqohName?: string;
  className?: string;
  signatureCtx?: ReportSignatureContext;
}) => {
  const { assessments, students, focusedStudent, halaqohName, className, signatureCtx } = params;
  const headerMeta = getSchoolHeaderMeta(signatureCtx?.schoolProfile);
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

  const headers = [
    'No',
    'Tanggal',
    'Kategori Mutabaah',
    'Nomor Induk (NIS)',
    'Nama Santri',
    'Kelas / Rombel',
    'Kelompok Halaqoh',
    'Guru / Wali Kelas',
    'Guru Pengampu Halaqoh',
    'Kepala Sekolah',
    'Materi (Surah / Jilid & Halaman Iqro)',
    'Jenis / Keputusan',
    'Skor 1 (Kelancaran/Huruf)',
    'Skor 2 (Makhraj/Sambung)',
    'Skor 3 (Tajwid/Mad)',
    'Predikat',
    'Catatan Guru / Pembimbing'
  ];

  const rows = targetAssessments.map((item, idx) => {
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
        ? `${item.iqroJilid} - ${item.iqroPage}`
        : item.surahOrJilid
      : item.surahOrJilid;

    return [
      idx + 1,
      `"${item.date}"`,
      `"${isIqro(item) ? 'Membaca Iqro' : 'Tahfidz Al-Qur\'an'}"`,
      `"${std?.id || item.studentId}"`,
      `"${std?.name || item.studentName}"`,
      `"${std?.className || item.className}"`,
      `"${std?.halaqohGroup || signers.halaqohGroupName}"`,
      `"${rowSigners.classTeacherName}"`,
      `"${rowSigners.halaqohMentorName}"`,
      `"${rowSigners.principalName}"`,
      `"${material.replace(/"/g, '""')}"`,
      `"${item.type} (${item.passed ? 'Tuntas/Lanjut' : 'Ulang/Murojaah'})"`,
      item.kelancaranScore,
      item.makhorijulHurufScore,
      item.ahkamTajwidScore,
      `"${item.grade}"`,
      `"${(item.teacherNote || '-').replace(/"/g, '""')}"`
    ];
  });

  const todayLabel = new Date().toLocaleDateString('id-ID');
  const scopeLabel = focusedStudent
    ? `${focusedStudent.name} (${focusedStudent.className} - ${focusedStudent.halaqohGroup})`
    : halaqohName || className || 'Semua Santri & Kelompok Halaqoh';

  const footer =
    `\n\nMengetahui;;;;;;Guru / Wali Kelas;;;;;;${headerMeta.cityLabel}, ${todayLabel}\n` +
    `Kepala Sekolah ${headerMeta.schoolName};;;;;;${signers.classTeacherTitle};;;;;;Guru Pengampu Halaqoh (${signers.halaqohShortGroupName})\n\n\n` +
    `( ${signers.principalName} );;;;;;( ${signers.classTeacherName} );;;;;;( ${signers.halaqohMentorName} )\n` +
    (signers.allMentorsSummary ? `\n"${signers.allMentorsSummary}"\n` : '');

  const csvContent =
    '\uFEFF' +
    `LAPORAN MUTABAAH TAHFIDZ & MEMBACA IQRO ${headerMeta.schoolName.toUpperCase()}\n` +
    `Cakupan: ${scopeLabel} | Kepala Sekolah: ${signers.principalName} | Guru Kelas: ${signers.classTeacherName} | Pengampu Halaqoh: ${signers.halaqohMentorName}\n\n` +
    [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\n') +
    footer;

  const safeSlug = focusedStudent
    ? focusedStudent.name.replace(/\s+/g, '_')
    : (halaqohName || className || 'Semua_Santri').replace(/[^a-zA-Z0-9]+/g, '_');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Laporan_Mutabaah_${safeSlug}_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
