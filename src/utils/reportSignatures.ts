import { HalaqohGroupInfo, SchoolProfile, Staff, Student, Teacher, User } from '../types';
import { SCHOOL_ASSETS } from '../assets/images';

export interface ReportSignatureContext {
  schoolProfile?: Partial<SchoolProfile>;
  teachers?: Teacher[];
  staff?: Staff[];
  halaqohGroups?: HalaqohGroupInfo[];
  users?: User[];
  halaqohName?: string;
  className?: string;
  students?: Student[];
  preferredSignerName?: string;
  preferredSignerTitle?: string;
}

const DEFAULT_PRINCIPAL = 'Hj. Siti Khadijah, M.Pd.I';
const DEFAULT_ADMIN_STAFF = 'Bunda Siti Rahmawati, S.E';
const DEFAULT_MENTOR = 'Ustadzah Fatimah Azzahra, S.Pd.I';

const normalizeText = (value?: string): string =>
  (value || '').trim().toLowerCase().replace(/\s+/g, ' ');

export const getSchoolHeaderMeta = (schoolProfile?: Partial<SchoolProfile>) => {
  const schoolName = schoolProfile?.name?.trim() || 'TK ISLAM AL MISHBAH';
  const motto = schoolProfile?.motto?.trim() || SCHOOL_ASSETS.schoolMotto;
  const address = schoolProfile?.address?.trim() || SCHOOL_ASSETS.address;
  const phone = schoolProfile?.phone?.trim() || SCHOOL_ASSETS.phone;
  const npsn = schoolProfile?.npsn?.trim() || SCHOOL_ASSETS.npsn;
  const email = schoolProfile?.email?.trim() || SCHOOL_ASSETS.email;
  const cityLabel = 'Jakarta';

  return {
    schoolName,
    motto,
    address,
    phone,
    npsn,
    email,
    cityLabel
  };
};

export const resolvePrincipalName = (ctx?: ReportSignatureContext): string => {
  const principalFromTeacher = ctx?.teachers?.find(
    (t) =>
      t.assignedDuty === 'Kepala Sekolah' ||
      normalizeText(t.position).includes('kepala sekolah')
  )?.name;

  const principalFromProfile = ctx?.schoolProfile?.principalName?.trim();
  const principalFromUser = ctx?.users?.find(
    (u) => u.isPrincipal || u.role === 'kepala_sekolah'
  )?.name;

  return principalFromProfile || principalFromTeacher || principalFromUser || DEFAULT_PRINCIPAL;
};

export const findHalaqohGroupInfo = (
  halaqohName?: string,
  halaqohGroups: HalaqohGroupInfo[] = []
): HalaqohGroupInfo | undefined => {
  const target = normalizeText(halaqohName);
  if (!target || halaqohGroups.length === 0) return undefined;

  return (
    halaqohGroups.find((g) => normalizeText(g.name) === target) ||
    halaqohGroups.find((g) => normalizeText(g.shortName) === target) ||
    halaqohGroups.find(
      (g) =>
        target.includes(normalizeText(g.shortName)) ||
        normalizeText(g.name).includes(target)
    )
  );
};

export const resolveTeacherNameFromGroup = (
  group?: HalaqohGroupInfo,
  teachers: Teacher[] = []
): string | undefined => {
  if (!group) return undefined;

  if (group.mentorTeacherId) {
    const linked = teachers.find((t) => t.id === group.mentorTeacherId);
    if (linked?.name) return linked.name;
  }

  const mentorKey = normalizeText(group.mentorName);
  if (mentorKey) {
    const matchedTeacher = teachers.find(
      (t) =>
        normalizeText(t.name) === mentorKey ||
        normalizeText(t.name).includes(mentorKey) ||
        mentorKey.includes(normalizeText(t.name))
    );
    if (matchedTeacher?.name) return matchedTeacher.name;
    return group.mentorName;
  }

  return undefined;
};

export const resolveHalaqohMentor = (params: {
  student?: Student;
  halaqohName?: string;
  halaqohGroups?: HalaqohGroupInfo[];
  teachers?: Teacher[];
  fallbackTeacherName?: string;
}): {
  mentorName: string;
  groupName: string;
  shortGroupName: string;
  mentorTeacher?: Teacher;
} => {
  const {
    student,
    halaqohName,
    halaqohGroups = [],
    teachers = [],
    fallbackTeacherName
  } = params;

  const targetGroupLabel = halaqohName || student?.halaqohGroup || '';
  const group = findHalaqohGroupInfo(targetGroupLabel, halaqohGroups);

  let mentorTeacher: Teacher | undefined;
  if (group?.mentorTeacherId) {
    mentorTeacher = teachers.find((t) => t.id === group.mentorTeacherId);
  }
  if (!mentorTeacher && group?.mentorName) {
    const mentorKey = normalizeText(group.mentorName);
    mentorTeacher = teachers.find(
      (t) =>
        normalizeText(t.name) === mentorKey ||
        normalizeText(t.name).includes(mentorKey) ||
        mentorKey.includes(normalizeText(t.name))
    );
  }
  if (!mentorTeacher && fallbackTeacherName) {
    const fbKey = normalizeText(fallbackTeacherName);
    mentorTeacher = teachers.find((t) => normalizeText(t.name) === fbKey);
  }
  if (!mentorTeacher) {
    mentorTeacher = teachers.find(
      (t) =>
        t.assignedDuty === 'Pembimbing Halaqoh' ||
        normalizeText(t.position).includes('halaqoh') ||
        normalizeText(t.position).includes('tahfidz')
    );
  }

  const mentorName =
    mentorTeacher?.name ||
    group?.mentorName?.trim() ||
    fallbackTeacherName?.trim() ||
    teachers[0]?.name ||
    DEFAULT_MENTOR;

  return {
    mentorName,
    groupName: group?.name || targetGroupLabel || 'Kelompok Halaqoh',
    shortGroupName: group?.shortName || (targetGroupLabel ? targetGroupLabel.split('(')[0].trim() : 'Halaqoh'),
    mentorTeacher
  };
};

export const resolveStudentAttendanceSigner = (
  ctx: ReportSignatureContext | undefined,
  className?: string,
  students: Student[] = []
): {
  signerName: string;
  signerTitle: string;
  halaqohMentorSummary?: string;
} => {
  if (ctx?.preferredSignerName && ctx?.preferredSignerTitle) {
    return {
      signerName: ctx.preferredSignerName,
      signerTitle: ctx.preferredSignerTitle
    };
  }

  const teachers = ctx?.teachers || [];
  const halaqohGroups = ctx?.halaqohGroups || [];
  const activeHalaqoh = ctx?.halaqohName?.trim();

  // 1. Specific Halaqoh selected -> always sign as that Halaqoh's live Guru Pengampu
  if (activeHalaqoh) {
    const resolved = resolveHalaqohMentor({
      halaqohName: activeHalaqoh,
      halaqohGroups,
      teachers
    });
    return {
      signerName: resolved.mentorName,
      signerTitle: `Guru Pengampu ${resolved.shortGroupName}`
    };
  }

  // 2. Specific Class selected -> match Wali Kelas or primary Halaqoh Mentor for that class
  const targetClass = normalizeText(className);
  if (targetClass && targetClass !== 'semua kelas') {
    const classTeacher = teachers.find(
      (t) =>
        normalizeText(t.position).includes(targetClass) ||
        t.teachingSubjects?.some((sub) => normalizeText(sub).includes(targetClass))
    );

    const studentsInClass = students.filter((s) => normalizeText(s.className) === targetClass);
    const groupCounts = new Map<string, number>();
    studentsInClass.forEach((s) => {
      if (s.halaqohGroup) {
        groupCounts.set(s.halaqohGroup, (groupCounts.get(s.halaqohGroup) || 0) + 1);
      }
    });
    const topGroupName = Array.from(groupCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
    const resolvedHalaqoh = topGroupName
      ? resolveHalaqohMentor({ halaqohName: topGroupName, halaqohGroups, teachers })
      : null;

    if (classTeacher) {
      return {
        signerName: classTeacher.name,
        signerTitle: `Wali Kelas / Guru Pengampu ${className}`,
        halaqohMentorSummary:
          resolvedHalaqoh && resolvedHalaqoh.mentorName !== classTeacher.name
            ? `Guru Pengampu Halaqoh: ${resolvedHalaqoh.mentorName} (${resolvedHalaqoh.shortGroupName})`
            : undefined
      };
    }

    if (resolvedHalaqoh) {
      return {
        signerName: resolvedHalaqoh.mentorName,
        signerTitle: `Guru Pengampu Halaqoh (${className})`
      };
    }
  }

  // 3. Multiple/All classes -> resolve Halaqoh Coordinator / Pembimbing Halaqoh + summary of all Halaqoh mentors
  const coordinator =
    teachers.find(
      (t) =>
        t.assignedDuty === 'Pembimbing Halaqoh' ||
        normalizeText(t.position).includes('halaqoh') ||
        normalizeText(t.position).includes('tahfidz')
    ) ||
    (halaqohGroups[0]
      ? teachers.find((t) => t.id === halaqohGroups[0].mentorTeacherId) ||
        teachers.find((t) => normalizeText(t.name) === normalizeText(halaqohGroups[0].mentorName))
      : undefined) ||
    teachers[0];

  const mentorList = halaqohGroups
    .map((g) => {
      const name = resolveTeacherNameFromGroup(g, teachers) || g.mentorName;
      return `${g.shortName}: ${name}`;
    })
    .filter(Boolean);

  return {
    signerName: coordinator?.name || halaqohGroups[0]?.mentorName || DEFAULT_MENTOR,
    signerTitle: 'Koordinator / Guru Pengampu Halaqoh',
    halaqohMentorSummary: mentorList.length > 0 ? `Pengampu Halaqoh: ${mentorList.join(' | ')}` : undefined
  };
};

export const resolvePersonnelAttendanceSigner = (
  ctx?: ReportSignatureContext
): { signerName: string; signerTitle: string } => {
  if (ctx?.preferredSignerName && ctx?.preferredSignerTitle) {
    return {
      signerName: ctx.preferredSignerName,
      signerTitle: ctx.preferredSignerTitle
    };
  }
  const staff = ctx?.staff || [];
  const tuStaff =
    staff.find(
      (s) =>
        normalizeText(s.department).includes('tata usaha') ||
        normalizeText(s.position).includes('tata usaha')
    ) || staff[0];

  return {
    signerName: tuStaff?.name || DEFAULT_ADMIN_STAFF,
    signerTitle: 'Tata Usaha & Kepegawaian'
  };
};

export const resolveStudentClassTeacher = (
  className?: string,
  teachers: Teacher[] = [],
  halaqohMentorFallback?: string
): { teacherName: string; teacherTitle: string } => {
  const targetClass = normalizeText(className);
  if (targetClass && targetClass !== 'semua kelas') {
    const matched =
      teachers.find(
        (t) =>
          (t.assignedDuty === 'Wali Kelas' || normalizeText(t.position).includes('wali kelas')) &&
          normalizeText(t.position).includes(targetClass)
      ) ||
      teachers.find(
        (t) =>
          normalizeText(t.position).includes(targetClass) ||
          t.teachingSubjects?.some((sub) => normalizeText(sub).includes(targetClass))
      );

    if (matched) {
      return {
        teacherName: matched.name,
        teacherTitle: `Guru / Wali Kelas ${className}`
      };
    }
  }

  const generalWali = teachers.find(
    (t) => t.assignedDuty === 'Wali Kelas' || normalizeText(t.position).includes('wali kelas')
  );
  const firstGuru = teachers.find((t) => t.assignedDuty !== 'Kepala Sekolah') || teachers[0];

  return {
    teacherName: generalWali?.name || firstGuru?.name || halaqohMentorFallback || DEFAULT_MENTOR,
    teacherTitle:
      targetClass && targetClass !== 'semua kelas'
        ? `Guru / Wali Kelas ${className}`
        : 'Koordinator Guru / Wali Kelas'
  };
};

export interface MutabaahSignersResult {
  principalName: string;
  classTeacherName: string;
  classTeacherTitle: string;
  halaqohMentorName: string;
  halaqohShortGroupName: string;
  halaqohGroupName: string;
  allMentorsSummary?: string;
}

export const resolveMutabaahSigners = (params: {
  student?: Student;
  className?: string;
  halaqohName?: string;
  schoolProfile?: Partial<SchoolProfile>;
  teachers?: Teacher[];
  halaqohGroups?: HalaqohGroupInfo[];
  users?: User[];
  fallbackTeacherName?: string;
}): MutabaahSignersResult => {
  const {
    student,
    className,
    halaqohName,
    schoolProfile,
    teachers = [],
    halaqohGroups = [],
    users = [],
    fallbackTeacherName
  } = params;

  const principalName = resolvePrincipalName({ schoolProfile, teachers, users });
  const mentorInfo = resolveHalaqohMentor({
    student,
    halaqohName,
    halaqohGroups,
    teachers,
    fallbackTeacherName
  });
  const classTeacher = resolveStudentClassTeacher(
    student?.className || className,
    teachers,
    mentorInfo.mentorName
  );

  const mentorList = halaqohGroups
    .map((g) => {
      const name = resolveTeacherNameFromGroup(g, teachers) || g.mentorName;
      return `${g.shortName}: ${name}`;
    })
    .filter(Boolean);

  return {
    principalName,
    classTeacherName: classTeacher.teacherName,
    classTeacherTitle: classTeacher.teacherTitle,
    halaqohMentorName: mentorInfo.mentorName,
    halaqohShortGroupName: mentorInfo.shortGroupName,
    halaqohGroupName: mentorInfo.groupName,
    allMentorsSummary:
      !student && !halaqohName && mentorList.length > 0
        ? `Pengampu Halaqoh: ${mentorList.join(' | ')}`
        : undefined
  };
};

