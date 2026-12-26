import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { createClient, type SupabaseClient, type RealtimeChannel } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_FILE = path.join(DATA_DIR, 'app-store.json');
const PORT = Number(process.env.PORT) || 3000;

const DEFAULT_SUPABASE_URL = 'https://chdaohcievegwnwphxtx.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_KcxH1RTyHmSLzbHSKk2cXg_rU6yyXIl';
const SUPABASE_ROW_ID = 'tk_almishbah_main';
const SUPABASE_CHANNEL_NAME = 'tk-almishbah-realtime';
const SERVER_INSTANCE_ID = crypto.randomUUID();

const normalizeSupabaseUrl = (rawUrl?: string): string => {
  const cleaned = (rawUrl || '').trim();
  if (!cleaned) return '';
  return cleaned.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
};

const SUPABASE_URL = normalizeSupabaseUrl(process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL);
const SUPABASE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_KEY ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY
).trim();

type SupabaseConnectionState =
  | 'connected'
  | 'needs_table_setup'
  | 'rls_blocked'
  | 'disconnected'
  | 'unconfigured';

let supabaseState: SupabaseConnectionState =
  SUPABASE_URL && SUPABASE_KEY ? 'disconnected' : 'unconfigured';
let accountsTableStatus: SupabaseConnectionState =
  SUPABASE_URL && SUPABASE_KEY ? 'disconnected' : 'unconfigured';
let supabaseLastError: string | null = null;
let lastCloudSyncAt: string | null = null;

let supabaseRealtimeConnected = false;

const buildDatabaseHealth = () => ({
  supabaseStatus: supabaseState,
  accountsTableStatus,
  supabaseRealtimeReady: supabaseRealtimeConnected,
  storage: supabaseState === 'connected' ? ('supabase+local-cache' as const) : ('local-cache' as const),
  supabaseProjectUrl: SUPABASE_URL || null,
  supabaseHint: supabaseLastError && supabaseState !== 'connected' ? supabaseLastError : null,
  lastCloudSyncAt
});

const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      })
    : null;

interface PublishSummary {
  studentsCount: number;
  teachersCount: number;
  staffCount: number;
  announcementsCount: number;
  galleryCount: number;
}

interface PublishHistoryEntry {
  version: number;
  publishedAt: string;
  publishedBy: string;
  note: string;
  summary: PublishSummary;
}

type AppSnapshot = Record<string, unknown>;

interface PersistedStore {
  storeId: string;
  publishedVersion: number;
  lastPublishedAt: string | null;
  publishedBy: string | null;
  publishNote: string | null;
  draftVersion: number;
  lastDraftSavedAt: string | null;
  draftSavedBy: string | null;
  lastActionLabel: string | null;
  publishedSnapshot: AppSnapshot | null;
  draftSnapshot: AppSnapshot | null;
  history: PublishHistoryEntry[];
}

interface SupabaseStoreRow {
  id: string;
  store_id: string;
  published_version: number;
  last_published_at: string | null;
  published_by: string | null;
  publish_note: string | null;
  draft_version: number;
  last_draft_saved_at: string | null;
  draft_saved_by: string | null;
  last_action_label: string | null;
  published_snapshot: AppSnapshot | null;
  draft_snapshot: AppSnapshot | null;
  history: PublishHistoryEntry[] | null;
  updated_at?: string;
}

interface UserAccount {
  id: string;
  username: string;
  password?: string;
  name: string;
  role: string;
  avatarUrl?: string;
  email?: string;
  phone?: string;
  isOwner?: boolean;
  isPrincipal?: boolean;
  relatedTeacherId?: string;
  relatedStaffId?: string;
  relatedStudentId?: string;
  position?: string;
}

interface SupabaseAccountRow {
  id: string;
  username: string;
  password: string;
  name: string;
  role: string;
  avatar_url: string | null;
  email: string | null;
  phone: string | null;
  is_owner: boolean;
  is_principal: boolean;
  related_teacher_id: string | null;
  related_staff_id: string | null;
  related_student_id: string | null;
  position: string | null;
  updated_at?: string;
}

interface AuditLogEntry {
  storeId: string;
  version: number;
  actionLabel: string;
  savedBy: string;
  summary: PublishSummary;
  timestamp: string;
}

const createStoreId = () => `store-${crypto.randomUUID()}`;
const PROCESS_FALLBACK_STORE_ID = createStoreId();

const DEFAULT_STORE: PersistedStore = {
  storeId: '',
  publishedVersion: 0,
  lastPublishedAt: null,
  publishedBy: null,
  publishNote: null,
  draftVersion: 0,
  lastDraftSavedAt: null,
  draftSavedBy: null,
  lastActionLabel: null,
  publishedSnapshot: null,
  draftSnapshot: null,
  history: []
};

const ensureDataDir = () => {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
};

const readLocalStore = (): PersistedStore => {
  try {
    ensureDataDir();
    if (!fs.existsSync(STORE_FILE)) {
      return { ...DEFAULT_STORE, storeId: PROCESS_FALLBACK_STORE_ID };
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedStore>;
    return {
      ...DEFAULT_STORE,
      ...parsed,
      storeId: parsed.storeId || PROCESS_FALLBACK_STORE_ID,
      history: Array.isArray(parsed.history) ? parsed.history : []
    };
  } catch (err) {
    console.error('Failed to read local store cache:', err);
    return { ...DEFAULT_STORE, storeId: PROCESS_FALLBACK_STORE_ID };
  }
};

const writeLocalStore = (store: PersistedStore) => {
  ensureDataDir();
  const payload = JSON.stringify({
    ...store,
    storeId: store.storeId || PROCESS_FALLBACK_STORE_ID
  });
  const tempFile = `${STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempFile, payload, 'utf-8');
  fs.renameSync(tempFile, STORE_FILE);
};

const rowToPersistedStore = (row: SupabaseStoreRow): PersistedStore => ({
  storeId: row.store_id || PROCESS_FALLBACK_STORE_ID,
  publishedVersion: Number(row.published_version || 0),
  lastPublishedAt: row.last_published_at || null,
  publishedBy: row.published_by || null,
  publishNote: row.publish_note || null,
  draftVersion: Number(row.draft_version || 0),
  lastDraftSavedAt: row.last_draft_saved_at || null,
  draftSavedBy: row.draft_saved_by || null,
  lastActionLabel: row.last_action_label || null,
  publishedSnapshot: row.published_snapshot || null,
  draftSnapshot: row.draft_snapshot || null,
  history: Array.isArray(row.history) ? row.history : []
});

const classifySupabaseErrorFor = (
  error: { code?: string; message?: string; status?: number },
  target: 'store' | 'accounts' = 'store'
) => {
  const code = String(error?.code || '');
  const msg = String(error?.message || '');
  if (target === 'store') {
    supabaseLastError = msg || code || 'Unknown Supabase error';
  }
  let nextState: SupabaseConnectionState = 'disconnected';
  if (code === 'PGRST205' || msg.includes('Could not find the table')) {
    nextState = 'needs_table_setup';
  } else if (
    code === '42501' ||
    msg.toLowerCase().includes('row-level security') ||
    msg.toLowerCase().includes('permission denied')
  ) {
    nextState = 'rls_blocked';
  }
  if (target === 'store') {
    supabaseState = nextState;
  } else {
    accountsTableStatus = nextState;
  }
};

const classifySupabaseError = (error: { code?: string; message?: string; status?: number }) =>
  classifySupabaseErrorFor(error, 'store');

const rowToUserAccount = (row: SupabaseAccountRow): UserAccount => ({
  id: row.id,
  username: row.username,
  password: row.password || 'password123',
  name: row.name,
  role: row.role,
  avatarUrl: row.avatar_url || '',
  ...(row.email ? { email: row.email } : {}),
  ...(row.phone ? { phone: row.phone } : {}),
  ...(row.is_owner ? { isOwner: true } : {}),
  ...(row.is_principal ? { isPrincipal: true } : {}),
  ...(row.related_teacher_id ? { relatedTeacherId: row.related_teacher_id } : {}),
  ...(row.related_staff_id ? { relatedStaffId: row.related_staff_id } : {}),
  ...(row.related_student_id ? { relatedStudentId: row.related_student_id } : {}),
  ...(row.position ? { position: row.position } : {})
});

const userAccountToRow = (u: UserAccount, nowIso: string): SupabaseAccountRow => ({
  id: String(u.id),
  username: String(u.username || '').trim().toLowerCase(),
  password: String(u.password || 'password123'),
  name: String(u.name || u.username || 'Pengguna'),
  role: String(u.role || 'guru'),
  avatar_url: u.avatarUrl || null,
  email: u.email || null,
  phone: u.phone || null,
  is_owner: Boolean(u.isOwner || u.role === 'owner'),
  is_principal: Boolean(u.isPrincipal || u.role === 'kepala_sekolah'),
  related_teacher_id: u.relatedTeacherId || null,
  related_staff_id: u.relatedStaffId || null,
  related_student_id: u.relatedStudentId || null,
  position: u.position || null,
  updated_at: nowIso
});

const normalizeAccountsList = (raw: unknown): UserAccount[] => {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, UserAccount>();
  const seenUsernames = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<UserAccount>;
    if (!rec.id || !rec.username) continue;
    const idStr = String(rec.id);
    const uname = String(rec.username).trim().toLowerCase();
    if (!uname) continue;
    if (seenUsernames.has(uname) && byId.get(idStr)?.username?.toLowerCase() !== uname) {
      continue;
    }
    seenUsernames.add(uname);
    byId.set(idStr, {
      id: idStr,
      username: uname,
      password: rec.password && String(rec.password).trim() ? String(rec.password) : 'password123',
      name: String(rec.name || uname),
      role: String(rec.role || 'guru'),
      avatarUrl: rec.avatarUrl || '',
      ...(rec.email ? { email: String(rec.email) } : {}),
      ...(rec.phone ? { phone: String(rec.phone) } : {}),
      ...(rec.isOwner ? { isOwner: true } : {}),
      ...(rec.isPrincipal ? { isPrincipal: true } : {}),
      ...(rec.relatedTeacherId ? { relatedTeacherId: String(rec.relatedTeacherId) } : {}),
      ...(rec.relatedStaffId ? { relatedStaffId: String(rec.relatedStaffId) } : {}),
      ...(rec.relatedStudentId ? { relatedStudentId: String(rec.relatedStudentId) } : {}),
      ...(rec.position ? { position: String(rec.position) } : {})
    });
  }
  return Array.from(byId.values());
};

const readAccountsFromSupabase = async (): Promise<UserAccount[] | null> => {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('portal_accounts')
      .select('*')
      .order('is_owner', { ascending: false })
      .order('role', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      classifySupabaseErrorFor(error, 'accounts');
      return null;
    }
    accountsTableStatus = 'connected';
    return (data as SupabaseAccountRow[] | null)?.map(rowToUserAccount) || [];
  } catch {
    accountsTableStatus = 'disconnected';
    return null;
  }
};

const syncAccountsToSupabase = async (
  rawUsers: unknown,
  deletedUserIds: string[] = []
): Promise<boolean> => {
  if (!supabase) return false;
  const accounts = normalizeAccountsList(rawUsers);
  try {
    if (deletedUserIds.length > 0) {
      const { error: delErr } = await supabase
        .from('portal_accounts')
        .delete()
        .in('id', deletedUserIds);
      if (delErr) {
        classifySupabaseErrorFor(delErr, 'accounts');
        return false;
      }
    }

    if (accounts.length > 0) {
      const nowIso = new Date().toISOString();
      const rows = accounts.map((u) => userAccountToRow(u, nowIso));
      let { error: upsertErr } = await supabase
        .from('portal_accounts')
        .upsert(rows, { onConflict: 'id' });

      if (upsertErr && upsertErr.code === '23505') {
        const activeIds = new Set(accounts.map((a) => a.id));
        const { data: existingRows } = await supabase.from('portal_accounts').select('id');
        const staleIds = (existingRows || [])
          .map((r: { id: string }) => r.id)
          .filter((id: string) => !activeIds.has(id));
        if (staleIds.length > 0) {
          await supabase.from('portal_accounts').delete().in('id', staleIds);
          const retryRes = await supabase
            .from('portal_accounts')
            .upsert(rows, { onConflict: 'id' });
          upsertErr = retryRes.error;
        }
      }

      if (upsertErr) {
        classifySupabaseErrorFor(upsertErr, 'accounts');
        return false;
      }
    }

    accountsTableStatus = 'connected';
    return true;
  } catch {
    accountsTableStatus = 'disconnected';
    return false;
  }
};

const mergeAccountsIntoStore = (
  store: PersistedStore,
  remoteAccounts: UserAccount[]
): PersistedStore => {
  if (remoteAccounts.length === 0) return store;
  const remoteById = new Map(remoteAccounts.map((u) => [u.id, u]));
  const mergeUsers = (existingRaw: unknown): UserAccount[] => {
    const existing = normalizeAccountsList(existingRaw);
    const mergedMap = new Map<string, UserAccount>();
    for (const u of existing) {
      const remote = remoteById.get(u.id);
      mergedMap.set(u.id, remote ? { ...u, ...remote } : u);
    }
    for (const remote of remoteAccounts) {
      if (!mergedMap.has(remote.id)) {
        mergedMap.set(remote.id, remote);
      }
    }
    return Array.from(mergedMap.values());
  };

  return {
    ...store,
    ...(store.publishedSnapshot
      ? {
          publishedSnapshot: {
            ...store.publishedSnapshot,
            users: mergeUsers(store.publishedSnapshot.users)
          }
        }
      : {}),
    ...(store.draftSnapshot
      ? {
          draftSnapshot: {
            ...store.draftSnapshot,
            users: mergeUsers(store.draftSnapshot.users)
          }
        }
      : {})
  };
};

const upsertSupabaseStore = async (
  store: PersistedStore,
  auditEntry?: AuditLogEntry
): Promise<boolean> => {
  if (!supabase) return false;
  try {
    const nowIso = new Date().toISOString();
    const { error } = await supabase.from('portal_store').upsert(
      {
        id: SUPABASE_ROW_ID,
        store_id: store.storeId || PROCESS_FALLBACK_STORE_ID,
        published_version: store.publishedVersion,
        last_published_at: store.lastPublishedAt,
        published_by: store.publishedBy,
        publish_note: store.publishNote,
        draft_version: store.draftVersion,
        last_draft_saved_at: store.lastDraftSavedAt,
        draft_saved_by: store.draftSavedBy,
        last_action_label: store.lastActionLabel,
        published_snapshot: store.publishedSnapshot,
        draft_snapshot: store.draftSnapshot,
        history: store.history,
        updated_at: nowIso
      },
      { onConflict: 'id' }
    );

    if (error) {
      classifySupabaseError(error);
      return false;
    }

    supabaseState = 'connected';
    supabaseLastError = null;
    lastCloudSyncAt = nowIso;

    if (auditEntry) {
      // Best-effort insert into SQL audit log table (non-blocking)
      void supabase
        .from('portal_updates')
        .insert({
          store_id: auditEntry.storeId,
          version: auditEntry.version,
          action_label: auditEntry.actionLabel,
          saved_by: auditEntry.savedBy,
          summary: auditEntry.summary,
          created_at: auditEntry.timestamp
        })
        .then(({ error: logErr }) => {
          if (logErr && logErr.code !== 'PGRST205') {
            console.warn('Supabase portal_updates audit log warning:', logErr.message);
          }
        });
    }
    return true;
  } catch (err) {
    supabaseState = 'disconnected';
    supabaseLastError = err instanceof Error ? err.message : String(err);
    return false;
  }
};

const syncNormalizedTablesToSupabase = async (
  snapshot: AppSnapshot | null | undefined,
  deletedIdsByKey: Record<string, string[]> = {}
) => {
  if (!supabase || !snapshot) return;
  const nowIso = new Date().toISOString();

  // 1. Sync Guru & Karyawan work schedules (Senin-Jumat)
  try {
    const profile = snapshot.schoolProfile as { workSchedule?: { guru?: unknown; karyawan?: unknown } } | undefined;
    if (profile?.workSchedule && (profile.workSchedule.guru || profile.workSchedule.karyawan)) {
      const scheduleRows = [
        ...(profile.workSchedule.guru
          ? [{ category: 'guru', schedule: profile.workSchedule.guru, updated_at: nowIso }]
          : []),
        ...(profile.workSchedule.karyawan
          ? [{ category: 'karyawan', schedule: profile.workSchedule.karyawan, updated_at: nowIso }]
          : [])
      ];
      if (scheduleRows.length > 0) {
        await supabase.from('work_schedules').upsert(scheduleRows, { onConflict: 'category' });
      }
    }
  } catch {
    // Optional normalized table: ignore if not yet created in Supabase
  }

  // 2. Sync Student Attendance records
  try {
    const deletedStudentAtt = Array.isArray(deletedIdsByKey.studentAttendance)
      ? deletedIdsByKey.studentAttendance.map(String)
      : [];
    if (deletedStudentAtt.length > 0) {
      await supabase.from('student_attendance').delete().in('id', deletedStudentAtt);
    }
    if (Array.isArray(snapshot.studentAttendance) && snapshot.studentAttendance.length > 0) {
      const rows = (snapshot.studentAttendance as Array<Record<string, unknown>>)
        .slice(0, 300)
        .filter((r) => r && r.id && r.studentId)
        .map((r) => ({
          id: String(r.id),
          student_id: String(r.studentId),
          student_name: String(r.studentName || ''),
          class_name: String(r.className || ''),
          date: String(r.date || ''),
          time: String(r.time || ''),
          status: String(r.status || 'Hadir'),
          method: String(r.method || 'Manual Guru'),
          notes: r.notes ? String(r.notes) : null,
          updated_at: nowIso
        }));
      if (rows.length > 0) {
        await supabase.from('student_attendance').upsert(rows, { onConflict: 'id' });
      }
    }
  } catch {
    // Optional normalized table
  }

  // 3. Sync Teacher & Staff Attendance records
  try {
    const deletedTeacherAtt = Array.isArray(deletedIdsByKey.teacherAttendance)
      ? deletedIdsByKey.teacherAttendance.map(String)
      : [];
    if (deletedTeacherAtt.length > 0) {
      await supabase.from('teacher_attendance').delete().in('id', deletedTeacherAtt);
    }
    if (Array.isArray(snapshot.teacherAttendance) && snapshot.teacherAttendance.length > 0) {
      const rows = (snapshot.teacherAttendance as Array<Record<string, unknown>>)
        .slice(0, 220)
        .filter((r) => r && r.id && r.teacherId)
        .map((r) => ({
          id: String(r.id),
          teacher_id: String(r.teacherId),
          teacher_name: String(r.teacherName || ''),
          date: String(r.date || ''),
          time: String(r.time || ''),
          check_out_time: r.checkOutTime ? String(r.checkOutTime) : null,
          status: String(r.status || 'Hadir Tepat Waktu'),
          notes: r.notes ? String(r.notes) : null,
          check_out_early: Boolean(r.checkOutEarly),
          updated_at: nowIso
        }));
      if (rows.length > 0) {
        await supabase.from('teacher_attendance').upsert(rows, { onConflict: 'id' });
      }
    }
  } catch {
    // Optional normalized table
  }

  // 4. Optional normalized mirror tables: students, teachers, staff, halaqoh_groups, halaqoh_assessments, spp_invoices
  const syncOptionalTable = async (
    tableName: string,
    snapshotKey: string,
    mapper: (row: Record<string, unknown>) => Record<string, unknown>
  ) => {
    try {
      const deleted = Array.isArray(deletedIdsByKey[snapshotKey])
        ? deletedIdsByKey[snapshotKey].map(String)
        : [];
      if (deleted.length > 0) {
        await supabase.from(tableName).delete().in('id', deleted);
      }
      const list = snapshot[snapshotKey];
      if (Array.isArray(list) && list.length > 0) {
        const rows = (list as Array<Record<string, unknown>>)
          .filter((r) => r && r.id)
          .map(mapper);
        if (rows.length > 0) {
          await supabase.from(tableName).upsert(rows, { onConflict: 'id' });
        }
      }
    } catch {
      // Optional normalized table: ignore if not yet created in Supabase
    }
  };

  await syncOptionalTable('students', 'students', (r) => ({
    id: String(r.id),
    nisn: String(r.nisn || ''),
    name: String(r.name || ''),
    nick_name: String(r.nickName || ''),
    gender: String(r.gender || 'L'),
    class_name: String(r.className || ''),
    halaqoh_group: String(r.halaqohGroup || ''),
    parent_name: String(r.parentName || ''),
    parent_phone: String(r.parentPhone || ''),
    parent_email: r.parentEmail ? String(r.parentEmail) : null,
    address: String(r.address || ''),
    birth_date: String(r.birthDate || ''),
    updated_at: nowIso
  }));

  await syncOptionalTable('teachers', 'teachers', (r) => ({
    id: String(r.id),
    nuptk: String(r.nuptk || ''),
    name: String(r.name || ''),
    gender: String(r.gender || 'P'),
    position: String(r.position || ''),
    assigned_duty: r.assignedDuty ? String(r.assignedDuty) : null,
    phone: String(r.phone || ''),
    email: String(r.email || ''),
    status: String(r.status || 'Aktif'),
    updated_at: nowIso
  }));

  await syncOptionalTable('staff', 'staff', (r) => ({
    id: String(r.id),
    nip: String(r.nip || ''),
    name: String(r.name || ''),
    department: String(r.department || ''),
    position: String(r.position || ''),
    assigned_duty: r.assignedDuty ? String(r.assignedDuty) : null,
    phone: String(r.phone || ''),
    status: String(r.status || 'Aktif'),
    updated_at: nowIso
  }));

  await syncOptionalTable('halaqoh_groups', 'halaqohGroups', (r) => ({
    id: String(r.id),
    name: String(r.name || ''),
    short_name: String(r.shortName || ''),
    mentor_teacher_id: r.mentorTeacherId ? String(r.mentorTeacherId) : null,
    mentor_name: String(r.mentorName || ''),
    focus: String(r.focus || ''),
    target_level: String(r.targetLevel || ''),
    room: String(r.room || ''),
    schedule_time: String(r.scheduleTime || ''),
    updated_at: nowIso
  }));

  await syncOptionalTable('halaqoh_assessments', 'halaqohAssessments', (r) => ({
    id: String(r.id),
    student_id: String(r.studentId || ''),
    student_name: String(r.studentName || ''),
    category: String(r.category || 'Tahfidz'),
    date: String(r.date || ''),
    surah_or_iqro: String(r.surahOrIqro || ''),
    grade: String(r.grade || ''),
    notes: r.notes ? String(r.notes) : null,
    teacher_name: String(r.teacherName || ''),
    updated_at: nowIso
  }));

  await syncOptionalTable('spp_invoices', 'sppInvoices', (r) => ({
    id: String(r.id),
    student_id: String(r.studentId || ''),
    student_name: String(r.studentName || ''),
    class_name: String(r.className || ''),
    payment_group: r.paymentGroup ? String(r.paymentGroup) : 'spp',
    category: String(r.category || ''),
    month_year: String(r.monthYear || ''),
    amount: Number(r.amount || 0),
    status: String(r.status || 'BELUM BAYAR'),
    paid_date: r.paidDate ? String(r.paidDate) : null,
    payment_method: r.paymentMethod ? String(r.paymentMethod) : null,
    description: r.description ? String(r.description) : null,
    updated_at: nowIso
  }));
};

const readStoreAsync = async (): Promise<PersistedStore> => {
  let effectiveStore = readLocalStore();
  if (!supabase) return effectiveStore;

  try {
    const { data, error } = await supabase
      .from('portal_store')
      .select('*')
      .eq('id', SUPABASE_ROW_ID)
      .maybeSingle<SupabaseStoreRow>();

    if (error) {
      classifySupabaseError(error);
    } else {
      supabaseState = 'connected';
      supabaseLastError = null;

      const remoteHasData = Boolean(
        data && (data.published_snapshot || data.draft_snapshot || data.published_version > 0)
      );
      const localHasData = Boolean(
        effectiveStore.publishedSnapshot ||
          effectiveStore.draftSnapshot ||
          effectiveStore.publishedVersion > 0
      );

      if (remoteHasData && data) {
        const remoteVersion = Number(data.published_version || 0);
        const localVersion = Number(effectiveStore.publishedVersion || 0);
        const remoteUpdatedMs = data.updated_at ? Date.parse(data.updated_at) : 0;
        const localUpdatedMs = effectiveStore.lastPublishedAt
          ? Date.parse(effectiveStore.lastPublishedAt)
          : 0;

        if (!localHasData || remoteVersion > localVersion || (remoteVersion === localVersion && remoteUpdatedMs > localUpdatedMs)) {
          effectiveStore = rowToPersistedStore(data);
          writeLocalStore(effectiveStore);
          lastCloudSyncAt = data.updated_at || data.last_published_at || new Date().toISOString();
        } else if (localVersion > remoteVersion) {
          // Local cache holds newer edits recorded while Supabase was unreachable: sync up automatically
          await upsertSupabaseStore(effectiveStore);
          await syncNormalizedTablesToSupabase(effectiveStore.publishedSnapshot || effectiveStore.draftSnapshot);
        } else {
          lastCloudSyncAt = data.updated_at || data.last_published_at || lastCloudSyncAt;
        }
      } else if (localHasData) {
        // Supabase table exists and is empty: auto-migrate existing local store
        await upsertSupabaseStore(effectiveStore);
        await syncNormalizedTablesToSupabase(effectiveStore.publishedSnapshot || effectiveStore.draftSnapshot);
      }
    }
  } catch (err) {
    supabaseState = 'disconnected';
    supabaseLastError = err instanceof Error ? err.message : String(err);
  }

  // Synchronize dedicated portal_accounts table with snapshot users
  const remoteAccounts = await readAccountsFromSupabase();
  if (remoteAccounts !== null) {
    if (remoteAccounts.length > 0) {
      effectiveStore = mergeAccountsIntoStore(effectiveStore, remoteAccounts);
      writeLocalStore(effectiveStore);
    } else {
      const seedUsers =
        effectiveStore.publishedSnapshot?.users || effectiveStore.draftSnapshot?.users;
      if (Array.isArray(seedUsers) && seedUsers.length > 0) {
        await syncAccountsToSupabase(seedUsers);
      }
    }
  }

  return effectiveStore;
};

let realtimeChannel: RealtimeChannel | null = null;
let realtimeChannelReady = false;

const publishSupabaseSignal = (store: PersistedStore, auditEntry?: AuditLogEntry) => {
  if (!realtimeChannel || !realtimeChannelReady) return;
  try {
    void realtimeChannel.send({
      type: 'broadcast',
      event: 'store:updated',
      payload: {
        serverInstanceId: SERVER_INSTANCE_ID,
        storeId: store.storeId,
        version: store.publishedVersion,
        actionLabel: auditEntry?.actionLabel || store.lastActionLabel || 'Pembaruan Data',
        savedBy: auditEntry?.savedBy || store.publishedBy || 'Pengguna Sekolah',
        timestamp: auditEntry?.timestamp || store.lastPublishedAt || new Date().toISOString()
      }
    });
  } catch {
    // ignore realtime broadcast send errors
  }
};

const writeStoreAsync = async (
  store: PersistedStore,
  auditEntry?: AuditLogEntry,
  deletedUserIds: string[] = [],
  deletedIdsByKey: Record<string, string[]> = {}
): Promise<{ supabaseSynced: boolean; accountsSynced: boolean }> => {
  writeLocalStore(store);
  const supabaseSynced = await upsertSupabaseStore(store, auditEntry);
  const snapshotToSync = store.publishedSnapshot || store.draftSnapshot;
  const storeUsers = snapshotToSync?.users;
  let accountsSynced = false;
  if (Array.isArray(storeUsers)) {
    accountsSynced = await syncAccountsToSupabase(storeUsers, deletedUserIds);
  }
  if (supabaseSynced && snapshotToSync) {
    await syncNormalizedTablesToSupabase(snapshotToSync, deletedIdsByKey);
  }
  publishSupabaseSignal(store, auditEntry);
  return { supabaseSynced, accountsSynced };
};

let writeQueue: Promise<unknown> = Promise.resolve();
const enqueueWrite = <T,>(task: () => Promise<T>): Promise<T> => {
  const next = writeQueue.then(task, task);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
};

const buildMeta = (store: PersistedStore, connectedClients = 0) => ({
  storeId: store.storeId,
  publishedVersion: store.publishedVersion,
  lastPublishedAt: store.lastPublishedAt,
  publishedBy: store.publishedBy,
  publishNote: store.publishNote,
  draftVersion: store.draftVersion,
  lastDraftSavedAt: store.lastDraftSavedAt,
  draftSavedBy: store.draftSavedBy,
  lastActionLabel: store.lastActionLabel,
  hasPublishedSnapshot: Boolean(store.publishedSnapshot),
  hasDraftSnapshot: Boolean(store.draftSnapshot),
  connectedClients,
  history: store.history
});

const extractSummary = (snapshot: AppSnapshot): PublishSummary => ({
  studentsCount: Array.isArray(snapshot.students) ? snapshot.students.length : 0,
  teachersCount: Array.isArray(snapshot.teachers) ? snapshot.teachers.length : 0,
  staffCount: Array.isArray(snapshot.staff) ? snapshot.staff.length : 0,
  announcementsCount: Array.isArray(snapshot.announcements) ? snapshot.announcements.length : 0,
  galleryCount: Array.isArray(snapshot.gallery) ? snapshot.gallery.length : 0
});

const mergeCollectionById = (
  key: string,
  existingArr: unknown[],
  incomingArr: unknown[],
  deletedIds: string[] = []
): unknown[] => {
  const deletedSet = new Set(deletedIds.map(String));
  const incomingById = new Map<string, Record<string, unknown>>();
  const incomingOrdered: Record<string, unknown>[] = [];

  for (const item of incomingArr) {
    if (item && typeof item === 'object' && 'id' in item) {
      const rec = item as Record<string, unknown>;
      const idStr = String(rec.id);
      if (!deletedSet.has(idStr) && !incomingById.has(idStr)) {
        incomingById.set(idStr, rec);
        incomingOrdered.push(rec);
      }
    }
  }

  // For chatMessages, preserve chronological append order (oldest -> newest)
  if (key === 'chatMessages') {
    const result: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    for (const item of existingArr) {
      if (item && typeof item === 'object' && 'id' in item) {
        const rec = item as Record<string, unknown>;
        const idStr = String(rec.id);
        if (deletedSet.has(idStr)) continue;
        result.push(incomingById.get(idStr) || rec);
        seen.add(idStr);
      }
    }
    for (const rec of incomingOrdered) {
      const idStr = String(rec.id);
      if (!seen.has(idStr)) {
        result.push(rec);
        seen.add(idStr);
      }
    }
    return result;
  }

  // Keep incoming items in their current order, then retain untouched existing items
  const remainingExisting: Record<string, unknown>[] = [];
  const incomingStudentDateKeys = new Set<string>();
  if (key === 'studentAttendance') {
    for (const rec of incomingOrdered) {
      if (rec.studentId && rec.date) {
        incomingStudentDateKeys.add(`${rec.studentId}__${rec.date}`);
      }
    }
  }

  for (const item of existingArr) {
    if (item && typeof item === 'object' && 'id' in item) {
      const rec = item as Record<string, unknown>;
      const idStr = String(rec.id);
      if (deletedSet.has(idStr) || incomingById.has(idStr)) continue;
      if (
        key === 'studentAttendance' &&
        rec.studentId &&
        rec.date &&
        incomingStudentDateKeys.has(`${rec.studentId}__${rec.date}`)
      ) {
        continue;
      }
      remainingExisting.push(rec);
    }
  }

  const merged = [...incomingOrdered, ...remainingExisting];

  if (key === 'notifications') {
    return merged.slice(0, 80);
  }
  return merged;
};

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  interface TrackedWs extends WebSocket {
    isAlive?: boolean;
    clientId?: string;
    userName?: string;
    userRole?: string;
  }

  interface LiveClientPresence {
    clientId: string;
    lastSeen: number;
    userName?: string;
    userRole?: string;
  }

  const sseClients = new Map<Response, LiveClientPresence>();
  const httpLiveClients = new Map<string, LiveClientPresence>();

  const pruneStaleHttpClients = () => {
    const cutoff = Date.now() - 45_000;
    httpLiveClients.forEach((entry, key) => {
      if (entry.lastSeen < cutoff) {
        httpLiveClients.delete(key);
      }
    });
  };

  const registerHttpClient = (clientId?: string, userName?: string, userRole?: string) => {
    pruneStaleHttpClients();
    if (!clientId) return;
    httpLiveClients.set(clientId, {
      clientId,
      lastSeen: Date.now(),
      userName: userName || undefined,
      userRole: userRole || undefined
    });
  };

  const getConnectedClientsCount = (): number => {
    pruneStaleHttpClients();
    const uniqueIds = new Set<string>();
    let anonymousCount = 0;
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        const tracked = client as TrackedWs;
        if (tracked.clientId) {
          uniqueIds.add(tracked.clientId);
        } else {
          anonymousCount++;
        }
      }
    });
    sseClients.forEach((entry) => {
      if (entry.clientId) {
        uniqueIds.add(entry.clientId);
      } else {
        anonymousCount++;
      }
    });
    httpLiveClients.forEach((_entry, cid) => {
      if (cid) {
        uniqueIds.add(cid);
      }
    });
    return uniqueIds.size + anonymousCount;
  };

  const broadcastRealtime = (payload: Record<string, unknown>) => {
    const raw = JSON.stringify(payload);
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(raw);
        } catch {
          // ignore broken socket write
        }
      }
    });
    const sseFrame = `data: ${raw}\n\n`;
    sseClients.forEach((_cid, res) => {
      try {
        res.write(sseFrame);
      } catch {
        sseClients.delete(res);
      }
    });
  };

  let lastKnownRemoteSignature = '';
  let remoteSyncInFlight = false;
  let remoteSyncQueued = false;

  const syncFromSupabaseRemoteEvent = async (hint?: {
    actionLabel?: string;
    savedBy?: string;
    timestamp?: string;
  }) => {
    if (remoteSyncInFlight) {
      remoteSyncQueued = true;
      return;
    }
    remoteSyncInFlight = true;
    try {
      const store = await readStoreAsync();
      const sig = `${store.storeId}:${store.publishedVersion}:${store.lastPublishedAt || ''}`;
      if (sig === lastKnownRemoteSignature || !store.publishedSnapshot) {
        return;
      }
      lastKnownRemoteSignature = sig;
      const connectedClients = getConnectedClientsCount();
      const meta = buildMeta(store, connectedClients);
      broadcastRealtime({
        type: 'snapshot:updated',
        meta,
        snapshot: store.publishedSnapshot,
        sourceClientId: null,
        actionLabel: hint?.actionLabel || store.lastActionLabel || 'Pembaruan Cloud Supabase',
        savedBy: hint?.savedBy || store.publishedBy || 'Pengguna Sekolah',
        timestamp: hint?.timestamp || store.lastPublishedAt || new Date().toISOString(),
        connectedClients
      });
    } finally {
      remoteSyncInFlight = false;
      if (remoteSyncQueued) {
        remoteSyncQueued = false;
        void syncFromSupabaseRemoteEvent();
      }
    }
  };

  // Subscribe to Supabase Realtime for cross-container sync (ais-dev <-> ais-pre) with auto-reconnect
  let supabaseResubscribeTimer: ReturnType<typeof setTimeout> | null = null;
  const ensureSupabaseRealtimeSubscribed = () => {
    if (!supabase) return;
    if (realtimeChannel && realtimeChannelReady) return;
    if (supabaseResubscribeTimer) {
      clearTimeout(supabaseResubscribeTimer);
      supabaseResubscribeTimer = null;
    }
    if (realtimeChannel) {
      try {
        void supabase.removeChannel(realtimeChannel);
      } catch {
        // ignore channel cleanup error
      }
      realtimeChannel = null;
      realtimeChannelReady = false;
    }

    const channel = supabase
      .channel(SUPABASE_CHANNEL_NAME)
      .on('broadcast', { event: 'store:updated' }, ({ payload }) => {
        const data = (payload || {}) as {
          serverInstanceId?: string;
          actionLabel?: string;
          savedBy?: string;
          timestamp?: string;
        };
        if (data.serverInstanceId === SERVER_INSTANCE_ID) return;
        void syncFromSupabaseRemoteEvent(data);
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'portal_store',
          filter: `id=eq.${SUPABASE_ROW_ID}`
        },
        (changePayload) => {
          const row = changePayload.new as Partial<SupabaseStoreRow> | undefined;
          if (!row) {
            void syncFromSupabaseRemoteEvent();
            return;
          }
          const sig = `${row.store_id || ''}:${row.published_version || 0}:${row.last_published_at || ''}`;
          if (sig === lastKnownRemoteSignature) return;
          void syncFromSupabaseRemoteEvent({
            actionLabel: row.last_action_label || undefined,
            savedBy: row.published_by || undefined,
            timestamp: row.last_published_at || undefined
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'portal_accounts'
        },
        () => {
          lastKnownRemoteSignature = '';
          void syncFromSupabaseRemoteEvent({
            actionLabel: 'Pembaruan Akun Database'
          });
        }
      )
      .subscribe((status) => {
        realtimeChannelReady = status === 'SUBSCRIBED';
        supabaseRealtimeConnected = realtimeChannelReady;
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          if (!supabaseResubscribeTimer) {
            supabaseResubscribeTimer = setTimeout(() => {
              supabaseResubscribeTimer = null;
              ensureSupabaseRealtimeSubscribed();
            }, 3500);
            supabaseResubscribeTimer.unref?.();
          }
        }
      });

    realtimeChannel = channel;
  };

  if (supabase) {
    ensureSupabaseRealtimeSubscribed();
  }

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const urlObj = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (urlObj.pathname === '/ws/realtime') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (ws: TrackedWs, req) => {
    let clientId = '';
    let userName = '';
    let userRole = '';
    try {
      const urlObj = new URL(req.url || '/', requestHost(req));
      clientId = urlObj.searchParams.get('clientId') || '';
      userName = urlObj.searchParams.get('userName') || '';
      userRole = urlObj.searchParams.get('userRole') || '';
    } catch {
      clientId = '';
    }
    ws.isAlive = true;
    ws.clientId = clientId || `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    ws.userName = userName || undefined;
    ws.userRole = userRole || undefined;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    const store = await readStoreAsync();
    lastKnownRemoteSignature = `${store.storeId}:${store.publishedVersion}:${store.lastPublishedAt || ''}`;
    const count = getConnectedClientsCount();
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'realtime:init',
            meta: buildMeta(store, count),
            database: buildDatabaseHealth(),
            snapshot: store.publishedSnapshot,
            connectedClients: count
          })
        );
      }
    } catch {
      // ignore send error on closing socket
    }

    broadcastRealtime({
      type: 'presence:update',
      connectedClients: count
    });

    ws.on('message', async (rawMsg) => {
      try {
        const parsed = JSON.parse(String(rawMsg)) as { type?: string; ts?: number };
        ws.isAlive = true;
        if (parsed?.type === 'ping') {
          const latestStore = await readStoreAsync();
          const currentCount = getConnectedClientsCount();
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: 'pong',
                ts: parsed.ts || Date.now(),
                connectedClients: currentCount,
                publishedVersion: latestStore.publishedVersion,
                hasPublishedSnapshot: Boolean(latestStore.publishedSnapshot)
              })
            );
          }
          return;
        }
        if (parsed?.type === 'sync:request' || parsed?.type === 'state:request') {
          const latestStore = await readStoreAsync();
          const currentCount = getConnectedClientsCount();
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: 'realtime:init',
                meta: buildMeta(latestStore, currentCount),
                database: buildDatabaseHealth(),
                snapshot: latestStore.publishedSnapshot,
                connectedClients: currentCount
              })
            );
          }
        }
      } catch {
        // ignore malformed message
      }
    });

    ws.on('close', () => {
      broadcastRealtime({
        type: 'presence:update',
        connectedClients: getConnectedClientsCount()
      });
    });
  });

  function requestHost(req: http.IncomingMessage) {
    return `http://${req.headers.host || 'localhost'}`;
  }

  const wsHeartbeat = setInterval(() => {
    wss.clients.forEach((client) => {
      const tracked = client as TrackedWs;
      if (tracked.isAlive === false) {
        tracked.terminate();
        return;
      }
      tracked.isAlive = false;
      try {
        tracked.ping();
      } catch {
        // ignore
      }
    });
  }, 20_000);
  wsHeartbeat.unref?.();

  app.use(express.json({ limit: '25mb' }));

  app.use('/api', (_req: Request, res: Response, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    ensureSupabaseRealtimeSubscribed();
    await readStoreAsync();
    const db = buildDatabaseHealth();
    res.json({
      ok: true,
      status: 'ready',
      realtime: 'websocket+sse+supabase',
      ...db,
      database: db,
      connectedClients: getConnectedClientsCount(),
      timestamp: new Date().toISOString()
    });
  });

  app.get('/api/supabase/status', async (_req: Request, res: Response) => {
    ensureSupabaseRealtimeSubscribed();
    const store = await readStoreAsync();
    const db = buildDatabaseHealth();
    const tableStats: Record<string, { connected: boolean; count: number | null }> = {};
    const coreTables = [
      'portal_store',
      'portal_accounts',
      'portal_updates',
      'work_schedules',
      'student_attendance',
      'teacher_attendance'
    ];
    const optionalTables = [
      'students',
      'teachers',
      'staff',
      'halaqoh_groups',
      'halaqoh_assessments',
      'spp_invoices'
    ];
    const optionalTableStats: Record<string, { connected: boolean; count: number | null }> = {};
    if (supabase) {
      await Promise.all([
        ...coreTables.map(async (tableName) => {
          try {
            const { count, error } = await supabase
              .from(tableName)
              .select('*', { count: 'exact', head: true });
            tableStats[tableName] = {
              connected: !error,
              count: error ? null : Number(count ?? 0)
            };
          } catch {
            tableStats[tableName] = { connected: false, count: null };
          }
        }),
        ...optionalTables.map(async (tableName) => {
          try {
            const { count, error } = await supabase
              .from(tableName)
              .select('*', { count: 'exact', head: true });
            optionalTableStats[tableName] = {
              connected: !error,
              count: error ? null : Number(count ?? 0)
            };
          } catch {
            optionalTableStats[tableName] = { connected: false, count: null };
          }
        })
      ]);
    }
    res.json({
      success: db.supabaseStatus === 'connected',
      connected: db.supabaseStatus === 'connected',
      realtimeChannelReady,
      database: db,
      publishedVersion: store.publishedVersion,
      connectedClients: getConnectedClientsCount(),
      tables: tableStats,
      optionalTables: optionalTableStats,
      timestamp: new Date().toISOString()
    });
  });

  app.get('/api/integrations', async (req: Request, res: Response) => {
    ensureSupabaseRealtimeSubscribed();
    const store = await readStoreAsync();
    const db = buildDatabaseHealth();

    const forwardedProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      .trim();
    const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim();
    const requestOrigin = forwardedHost ? `${forwardedProto}://${forwardedHost}` : '';

    const rawEnvAppUrl = String(process.env.APP_URL || '').trim();
    const envAppUrl =
      rawEnvAppUrl && rawEnvAppUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(rawEnvAppUrl)
        ? rawEnvAppUrl.replace(/\/+$/, '')
        : '';

    const activeOrigin = requestOrigin || envAppUrl || 'http://localhost:3000';
    const sharedPublicOrigin = activeOrigin.includes('://ais-dev-')
      ? activeOrigin.replace('://ais-dev-', '://ais-pre-')
      : envAppUrl && envAppUrl.includes('://ais-dev-')
      ? envAppUrl.replace('://ais-dev-', '://ais-pre-')
      : activeOrigin;

    const extractHost = (urlStr: string): string => {
      try {
        return new URL(urlStr).host;
      } catch {
        return urlStr.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
      }
    };

    const activeHost = extractHost(activeOrigin);
    const sharedPublicHost = extractHost(sharedPublicOrigin);
    const supabaseHost = SUPABASE_URL ? extractHost(SUPABASE_URL) : '';
    const wsProtocol = activeOrigin.startsWith('https://') ? 'wss' : 'ws';
    const mapsConfigured = Boolean(
      (process.env.VITE_GOOGLE_MAPS_API_KEY &&
        process.env.VITE_GOOGLE_MAPS_API_KEY !== 'MY_GOOGLE_MAPS_API_KEY') ||
        (process.env.GOOGLE_MAPS_API_KEY &&
          process.env.GOOGLE_MAPS_API_KEY !== 'MY_GOOGLE_MAPS_API_KEY')
    );

    const domains = [
      {
        id: 'portal-public',
        name: 'Domain Portal Publik (Pengguna)',
        category: 'portal',
        domain: sharedPublicHost,
        url: sharedPublicOrigin,
        protocol: sharedPublicOrigin.startsWith('https://') ? 'HTTPS' : 'HTTP',
        status: 'connected' as const,
        description:
          'Domain utama yang digunakan Kepala Sekolah, Guru, Karyawan, dan Wali Murid untuk mengakses aplikasi.',
        detail: `Versi live v${store.publishedVersion || 1}`
      },
      {
        id: 'portal-active',
        name: 'Domain Sesi Aktif Saat Ini',
        category: 'portal',
        domain: activeHost,
        url: activeOrigin,
        protocol: activeOrigin.startsWith('https://') ? 'HTTPS' : 'HTTP',
        status: 'connected' as const,
        description:
          'Alamat host yang sedang melayani permintaan halaman, API server, dan pemasangan PWA di perangkat ini.',
        detail: `${getConnectedClientsCount()} perangkat aktif`
      },
      {
        id: 'supabase-cloud',
        name: 'Database Cloud Supabase',
        category: 'database',
        domain: supabaseHost || 'Belum dikonfigurasi',
        url: SUPABASE_URL || '',
        protocol: 'HTTPS / PostgreSQL',
        status:
          db.supabaseStatus === 'connected'
            ? ('connected' as const)
            : supabaseHost
            ? ('warning' as const)
            : ('unconfigured' as const),
        description:
          'Penyimpanan utama data sekolah, akun pengguna, absensi santri & guru, halaqoh, jadwal kerja, serta SPP.',
        detail: realtimeChannelReady
          ? 'Database & Realtime aktif'
          : db.supabaseStatus === 'connected'
          ? 'Database tersambung'
          : 'Menunggu sinkronisasi'
      },
      {
        id: 'realtime-channel',
        name: 'Saluran Real-Time Portal',
        category: 'portal',
        domain: `${activeHost}/ws`,
        url: `${wsProtocol}://${activeHost}/ws`,
        protocol: wsProtocol.toUpperCase() + ' / SSE',
        status: 'connected' as const,
        description:
          'Sinkronisasi otomatis dua arah antara server portal dan semua perangkat pengguna tanpa perlu muat ulang.',
        detail: realtimeChannelReady ? 'Terhubung dengan Supabase Realtime' : 'Mode sinkron portal aktif'
      },
      {
        id: 'google-maps',
        name: 'Google Maps & Pelacakan Safe Zone',
        category: 'external',
        domain: 'maps.googleapis.com',
        url: 'https://maps.googleapis.com',
        protocol: 'HTTPS',
        status: mapsConfigured ? ('connected' as const) : ('ready' as const),
        description:
          'Integrasi peta lokasi sekolah dan radius kehadiran GPS (Safe Zone) pada menu absensi & pelacakan.',
        detail: mapsConfigured ? 'API Maps aktif' : 'Mode koordinat GPS bawaan'
      },
      {
        id: 'whatsapp-share',
        name: 'Gerbang Berbagi WhatsApp',
        category: 'external',
        domain: 'wa.me',
        url: 'https://wa.me',
        protocol: 'HTTPS',
        status: 'connected' as const,
        description:
          'Integrasi pengiriman cepat link portal, mutabaah halaqoh, pengumuman, dan informasi pembayaran ke Wali Murid.',
        detail: 'Siap digunakan'
      }
    ];

    res.json({
      success: true,
      activeDomain: activeHost,
      publicDomain: sharedPublicHost,
      supabaseDomain: supabaseHost || null,
      supabaseConnected: db.supabaseStatus === 'connected',
      realtimeChannelReady,
      publishedVersion: store.publishedVersion,
      connectedClients: getConnectedClientsCount(),
      lastCloudSyncAt: db.lastCloudSyncAt,
      domains,
      timestamp: new Date().toISOString()
    });
  });

  app.get('/api/database/schema', (_req: Request, res: Response) => {
    try {
      const schemaPath = path.resolve(__dirname, 'supabase-schema.sql');
      const sql = fs.existsSync(schemaPath) ? fs.readFileSync(schemaPath, 'utf-8') : '';
      res.json({
        success: Boolean(sql),
        sql,
        supabaseProjectUrl: SUPABASE_URL || null
      });
    } catch {
      res.status(500).json({
        success: false,
        sql: '',
        message: 'Gagal membaca file skema SQL Supabase.'
      });
    }
  });

  app.get('/api/accounts', async (_req: Request, res: Response) => {
    const remoteAccounts = await readAccountsFromSupabase();
    if (remoteAccounts && remoteAccounts.length > 0) {
      res.json({
        success: true,
        source: 'supabase:portal_accounts',
        accounts: remoteAccounts
      });
      return;
    }
    const store = await readStoreAsync();
    const fallbackAccounts = normalizeAccountsList(
      store.publishedSnapshot?.users || store.draftSnapshot?.users
    );
    res.json({
      success: true,
      source: accountsTableStatus === 'connected' ? 'supabase:portal_accounts' : 'local-cache',
      accounts: fallbackAccounts
    });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const body = (req.body || {}) as { username?: string; password?: string };
    const cleanInput = String(body.username || '').trim().toLowerCase();
    const cleanPass = String(body.password ?? '');

    if (!cleanInput || !cleanPass) {
      res.status(400).json({
        success: false,
        serverEmpty: false,
        message: 'Username dan kata sandi wajib diisi.'
      });
      return;
    }

    const store = await readStoreAsync();
    const remoteAccounts = await readAccountsFromSupabase();
    const storeAccounts = normalizeAccountsList(
      store.publishedSnapshot?.users || store.draftSnapshot?.users
    );
    const accounts =
      remoteAccounts && remoteAccounts.length > 0 ? remoteAccounts : storeAccounts;

    if (accounts.length === 0) {
      res.status(404).json({
        success: false,
        serverEmpty: true,
        message: 'Data akun pada server sedang diinisialisasi.'
      });
      return;
    }

    const found = accounts.find(
      (u) =>
        u.username.toLowerCase() === cleanInput ||
        u.name.toLowerCase() === cleanInput ||
        (u.email && u.email.toLowerCase() === cleanInput)
    );

    if (found && (found.password || 'password123') === cleanPass) {
      res.json({
        success: true,
        user: found,
        meta: buildMeta(store, getConnectedClientsCount()),
        snapshot: store.publishedSnapshot
      });
      return;
    }

    res.status(401).json({
      success: false,
      serverEmpty: false,
      message:
        'Nama akun, username, atau kata sandi tidak cocok dengan data yang tersimpan di database.'
    });
  });

  app.post('/api/auth/change-password', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      userId?: string;
      oldPassword?: string;
      newPassword?: string;
      clientId?: string;
    };
    const userId = String(body.userId || '').trim();
    const oldPassword = String(body.oldPassword ?? '');
    const newPassword = String(body.newPassword ?? '');

    if (!userId || !newPassword.trim() || newPassword.trim().length < 4) {
      res.status(400).json({
        success: false,
        message: 'Kata sandi baru minimal 4 karakter.'
      });
      return;
    }

    const result = await enqueueWrite(async () => {
      const store = await readStoreAsync();
      const currentUsers = normalizeAccountsList(
        store.publishedSnapshot?.users || store.draftSnapshot?.users
      );
      const idx = currentUsers.findIndex((u) => u.id === userId);
      if (idx === -1) {
        return {
          status: 404,
          payload: { success: false, message: 'Akun pengguna tidak ditemukan di database.' }
        };
      }
      const target = currentUsers[idx];
      if ((target.password || 'password123') !== oldPassword) {
        return {
          status: 401,
          payload: { success: false, message: 'Kata sandi lama tidak sesuai.' }
        };
      }

      const updatedUser: UserAccount = { ...target, password: newPassword.trim() };
      const nextUsers = [...currentUsers];
      nextUsers[idx] = updatedUser;
      const baseSnap = store.publishedSnapshot || store.draftSnapshot || {};
      const nextSnapshot: AppSnapshot = { ...baseSnap, users: nextUsers };
      const now = new Date().toISOString();
      const nextVersion = store.publishedVersion + 1;
      const actionLabel = 'Pembaruan Kata Sandi';
      const author = `${updatedUser.name} (@${updatedUser.username})`;
      const summary = extractSummary(nextSnapshot);

      const updatedStore: PersistedStore = {
        ...store,
        publishedVersion: nextVersion,
        lastPublishedAt: now,
        publishedBy: author,
        publishNote: actionLabel,
        draftVersion: Math.max(store.draftVersion + 1, nextVersion),
        lastDraftSavedAt: now,
        draftSavedBy: author,
        lastActionLabel: actionLabel,
        publishedSnapshot: nextSnapshot,
        draftSnapshot: nextSnapshot,
        history: [
          { version: nextVersion, publishedAt: now, publishedBy: author, note: actionLabel, summary },
          ...store.history
        ].slice(0, 50)
      };

      lastKnownRemoteSignature = `${updatedStore.storeId}:${updatedStore.publishedVersion}:${now}`;
      await writeStoreAsync(updatedStore, {
        storeId: updatedStore.storeId,
        version: nextVersion,
        actionLabel,
        savedBy: author,
        summary,
        timestamp: now
      });

      const connectedClients = getConnectedClientsCount();
      const meta = buildMeta(updatedStore, connectedClients);
      broadcastRealtime({
        type: 'snapshot:updated',
        meta,
        snapshot: nextSnapshot,
        sourceClientId: body.clientId || req.header('x-client-id') || null,
        actionLabel,
        savedBy: author,
        timestamp: now,
        connectedClients
      });

      return {
        status: 200,
        payload: { success: true, message: 'Kata sandi berhasil diperbarui ke database!', user: updatedUser, meta }
      };
    });

    res.status(result.status).json(result.payload);
  });

  app.post('/api/accounts/credentials', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      requesterId?: string;
      userId?: string;
      username?: string;
      password?: string;
      clientId?: string;
    };
    const requesterId = String(body.requesterId || '').trim();
    const userId = String(body.userId || '').trim();
    const cleanUsername = String(body.username || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '.');

    if (!userId || !cleanUsername) {
      res.status(400).json({
        success: false,
        message: 'Username tidak boleh kosong.'
      });
      return;
    }

    const result = await enqueueWrite(async () => {
      const store = await readStoreAsync();
      const currentUsers = normalizeAccountsList(
        store.publishedSnapshot?.users || store.draftSnapshot?.users
      );
      const requester = currentUsers.find((u) => u.id === requesterId);
      const isOwner = Boolean(
        requester &&
          (requester.isOwner ||
            requester.role === 'owner' ||
            requester.username.toLowerCase() === 'pemilik.akun')
      );
      if (!isOwner) {
        return {
          status: 403,
          payload: {
            success: false,
            message: 'Hanya Pemilik Akun yang dapat mengubah kredensial pengguna.'
          }
        };
      }

      if (currentUsers.some((u) => u.id !== userId && u.username.toLowerCase() === cleanUsername)) {
        return {
          status: 409,
          payload: {
            success: false,
            message: `Username "${cleanUsername}" sudah digunakan akun lain.`
          }
        };
      }

      const idx = currentUsers.findIndex((u) => u.id === userId);
      if (idx === -1) {
        return {
          status: 404,
          payload: { success: false, message: 'Akun pengguna tidak ditemukan.' }
        };
      }

      const target = currentUsers[idx];
      const updatedUser: UserAccount = {
        ...target,
        username: cleanUsername,
        ...(body.password && body.password.trim() ? { password: body.password.trim() } : {})
      };
      const nextUsers = [...currentUsers];
      nextUsers[idx] = updatedUser;
      const baseSnap = store.publishedSnapshot || store.draftSnapshot || {};
      const nextSnapshot: AppSnapshot = { ...baseSnap, users: nextUsers };
      const now = new Date().toISOString();
      const nextVersion = store.publishedVersion + 1;
      const actionLabel = 'Pembaruan Kredensial Akun';
      const author = `${requester!.name} (@${requester!.username})`;
      const summary = extractSummary(nextSnapshot);

      const updatedStore: PersistedStore = {
        ...store,
        publishedVersion: nextVersion,
        lastPublishedAt: now,
        publishedBy: author,
        publishNote: actionLabel,
        draftVersion: Math.max(store.draftVersion + 1, nextVersion),
        lastDraftSavedAt: now,
        draftSavedBy: author,
        lastActionLabel: actionLabel,
        publishedSnapshot: nextSnapshot,
        draftSnapshot: nextSnapshot,
        history: [
          { version: nextVersion, publishedAt: now, publishedBy: author, note: actionLabel, summary },
          ...store.history
        ].slice(0, 50)
      };

      lastKnownRemoteSignature = `${updatedStore.storeId}:${updatedStore.publishedVersion}:${now}`;
      await writeStoreAsync(updatedStore, {
        storeId: updatedStore.storeId,
        version: nextVersion,
        actionLabel,
        savedBy: author,
        summary,
        timestamp: now
      });

      const connectedClients = getConnectedClientsCount();
      const meta = buildMeta(updatedStore, connectedClients);
      broadcastRealtime({
        type: 'snapshot:updated',
        meta,
        snapshot: nextSnapshot,
        sourceClientId: body.clientId || req.header('x-client-id') || null,
        actionLabel,
        savedBy: author,
        timestamp: now,
        connectedClients
      });

      return {
        status: 200,
        payload: { success: true, message: 'Kredensial akun berhasil disimpan ke database.', user: updatedUser, meta }
      };
    });

    res.status(result.status).json(result.payload);
  });

  app.get('/api/realtime/events', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const cid =
      typeof req.query.clientId === 'string' && req.query.clientId
        ? req.query.clientId
        : `sse-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const userName = typeof req.query.userName === 'string' ? req.query.userName : undefined;
    const userRole = typeof req.query.userRole === 'string' ? req.query.userRole : undefined;

    sseClients.set(res, {
      clientId: cid,
      lastSeen: Date.now(),
      userName,
      userRole
    });

    if (!res.writableEnded) {
      res.write(': connected\n\n');
    }

    ensureSupabaseRealtimeSubscribed();
    const store = await readStoreAsync();
    const count = getConnectedClientsCount();
    if (!res.writableEnded) {
      res.write(
        `data: ${JSON.stringify({
          type: 'realtime:init',
          meta: buildMeta(store, count),
          database: buildDatabaseHealth(),
          snapshot: store.publishedSnapshot,
          connectedClients: count
        })}\n\n`
      );
    }

    broadcastRealtime({
      type: 'presence:update',
      connectedClients: count
    });

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 15_000);

    const cleanupSse = () => {
      clearInterval(keepAlive);
      if (sseClients.delete(res)) {
        broadcastRealtime({
          type: 'presence:update',
          connectedClients: getConnectedClientsCount()
        });
      }
    };

    req.on('close', cleanupSse);
    res.on('error', cleanupSse);
  });

  app.post('/api/realtime/activate', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      clientId?: string;
      userName?: string;
      userRole?: string;
    };
    const cid =
      (typeof body.clientId === 'string' && body.clientId.trim()) ||
      req.header('x-client-id') ||
      `live-${Date.now()}`;
    registerHttpClient(cid, body.userName, body.userRole);
    ensureSupabaseRealtimeSubscribed();
    const store = await readStoreAsync();
    const count = getConnectedClientsCount();
    broadcastRealtime({
      type: 'presence:update',
      connectedClients: count
    });
    res.json({
      success: true,
      online: true,
      supabaseRealtimeReady: realtimeChannelReady,
      connectedClients: count,
      meta: buildMeta(store, count),
      database: buildDatabaseHealth(),
      snapshot: store.publishedSnapshot,
      timestamp: new Date().toISOString()
    });
  });

  app.get('/api/realtime/poll', async (req: Request, res: Response) => {
    const cid =
      (typeof req.query.clientId === 'string' && req.query.clientId.trim()) ||
      req.header('x-client-id') ||
      '';
    const userName = typeof req.query.userName === 'string' ? req.query.userName : undefined;
    const userRole = typeof req.query.userRole === 'string' ? req.query.userRole : undefined;
    const sinceVersion = Number(req.query.sinceVersion ?? -1);
    if (cid) {
      registerHttpClient(cid, userName, userRole);
    }
    ensureSupabaseRealtimeSubscribed();
    const store = await readStoreAsync();
    const count = getConnectedClientsCount();
    const includeSnapshot =
      Boolean(store.publishedSnapshot) &&
      (Number.isNaN(sinceVersion) || sinceVersion < 0 || store.publishedVersion !== sinceVersion);

    res.json({
      success: true,
      online: true,
      supabaseRealtimeReady: realtimeChannelReady,
      connectedClients: count,
      meta: buildMeta(store, count),
      database: buildDatabaseHealth(),
      ...(includeSnapshot ? { snapshot: store.publishedSnapshot } : {}),
      timestamp: new Date().toISOString()
    });
  });

  app.get('/api/publish/status', async (_req: Request, res: Response) => {
    const store = await readStoreAsync();
    res.json({
      success: true,
      meta: buildMeta(store, getConnectedClientsCount()),
      database: buildDatabaseHealth()
    });
  });

  app.get('/api/publish/snapshot', async (_req: Request, res: Response) => {
    const store = await readStoreAsync();
    res.json({
      success: true,
      meta: buildMeta(store, getConnectedClientsCount()),
      database: buildDatabaseHealth(),
      snapshot: store.publishedSnapshot
    });
  });

  // Idempotent server bootstrap: seeds initial portal data if server & Supabase stores are empty,
  // even when Pemilik Akun is offline/not accessing the app. Never overwrites existing data.
  app.post('/api/bootstrap', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      snapshot?: AppSnapshot;
      savedBy?: string;
      clientId?: string;
    };

    const result = await enqueueWrite(async () => {
      const store = await readStoreAsync();
      const connectedClients = getConnectedClientsCount();

      if (store.publishedSnapshot || store.draftSnapshot) {
        const existingSnapshot = store.publishedSnapshot || store.draftSnapshot;
        return {
          status: 200,
          payload: {
            success: true,
            bootstrapped: false,
            meta: buildMeta(store, connectedClients),
            snapshot: existingSnapshot
          }
        };
      }

      if (!body.snapshot || typeof body.snapshot !== 'object') {
        return {
          status: 400,
          payload: {
            success: false,
            message: 'Snapshot awal tidak valid untuk inisialisasi server.'
          }
        };
      }

      const now = new Date().toISOString();
      const author = (body.savedBy || 'Inisialisasi Portal Otomatis').trim();
      const actionLabel = 'Inisialisasi Otomatis Server Portal';
      const nextVersion = Math.max(1, store.publishedVersion + 1);
      const summary = extractSummary(body.snapshot);

      const historyEntry: PublishHistoryEntry = {
        version: nextVersion,
        publishedAt: now,
        publishedBy: author,
        note: actionLabel,
        summary
      };

      const updatedStore: PersistedStore = {
        ...store,
        publishedVersion: nextVersion,
        lastPublishedAt: now,
        publishedBy: author,
        publishNote: actionLabel,
        draftVersion: Math.max(store.draftVersion + 1, nextVersion),
        lastDraftSavedAt: now,
        draftSavedBy: author,
        lastActionLabel: actionLabel,
        publishedSnapshot: body.snapshot,
        draftSnapshot: body.snapshot,
        history: [historyEntry, ...store.history].slice(0, 50)
      };

      lastKnownRemoteSignature = `${updatedStore.storeId}:${updatedStore.publishedVersion}:${now}`;
      await writeStoreAsync(updatedStore, {
        storeId: updatedStore.storeId,
        version: nextVersion,
        actionLabel,
        savedBy: author,
        summary,
        timestamp: now
      });

      const meta = buildMeta(updatedStore, connectedClients);

      broadcastRealtime({
        type: 'snapshot:updated',
        meta,
        snapshot: body.snapshot,
        sourceClientId: body.clientId || req.header('x-client-id') || null,
        actionLabel,
        savedBy: author,
        timestamp: now,
        connectedClients
      });

      return {
        status: 200,
        payload: {
          success: true,
          bootstrapped: true,
          meta,
          database: buildDatabaseHealth(),
          snapshot: body.snapshot
        }
      };
    });

    res.status(result.status).json(result.payload);
  });

  app.post('/api/sync/database', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      snapshot?: AppSnapshot;
      savedBy?: string;
      actionLabel?: string;
      clientId?: string;
    };

    const result = await enqueueWrite(async () => {
      const store = await readStoreAsync();
      const targetSnapshot =
        body.snapshot && typeof body.snapshot === 'object'
          ? body.snapshot
          : store.publishedSnapshot || store.draftSnapshot;

      if (!targetSnapshot) {
        return {
          status: 400,
          payload: {
            success: false,
            cloudSynced: false,
            database: buildDatabaseHealth(),
            message: 'Belum ada data portal yang siap disinkronkan ke database.'
          }
        };
      }

      const now = new Date().toISOString();
      const nextVersion = Math.max(1, store.publishedVersion + 1);
      const author = (body.savedBy || 'Sinkronisasi Database').trim();
      const actionLabel = (body.actionLabel || 'Sinkronisasi & Auto-Save Database').trim();
      const summary = extractSummary(targetSnapshot);

      const updatedStore: PersistedStore = {
        ...store,
        publishedVersion: nextVersion,
        lastPublishedAt: now,
        publishedBy: author,
        publishNote: actionLabel,
        draftVersion: Math.max(store.draftVersion + 1, nextVersion),
        lastDraftSavedAt: now,
        draftSavedBy: author,
        lastActionLabel: actionLabel,
        publishedSnapshot: targetSnapshot,
        draftSnapshot: targetSnapshot,
        history: [
          { version: nextVersion, publishedAt: now, publishedBy: author, note: actionLabel, summary },
          ...store.history
        ].slice(0, 50)
      };

      lastKnownRemoteSignature = `${updatedStore.storeId}:${updatedStore.publishedVersion}:${now}`;
      const writeOutcome = await writeStoreAsync(updatedStore, {
        storeId: updatedStore.storeId,
        version: nextVersion,
        actionLabel,
        savedBy: author,
        summary,
        timestamp: now
      });

      const connectedClients = getConnectedClientsCount();
      const meta = buildMeta(updatedStore, connectedClients);
      const database = buildDatabaseHealth();

      broadcastRealtime({
        type: 'snapshot:updated',
        meta,
        database,
        snapshot: targetSnapshot,
        sourceClientId: body.clientId || req.header('x-client-id') || null,
        actionLabel,
        savedBy: author,
        timestamp: now,
        connectedClients
      });

      const message = writeOutcome.supabaseSynced
        ? writeOutcome.accountsSynced
          ? `Semua data, akun, jadwal & absensi berhasil tersinkron dan tersimpan otomatis ke Supabase Cloud (v${nextVersion}).`
          : `Data portal tersinkron ke Supabase Cloud (v${nextVersion}), namun tabel akun (portal_accounts) masih perlu disiapkan.`
        : `Data tersimpan aman di server & cache lokal (v${nextVersion}). Koneksi tulis Supabase menunggu izin tabel/RLS: ${
            supabaseLastError || supabaseState
          }.`;

      return {
        status: 200,
        payload: {
          success: true,
          cloudSynced: writeOutcome.supabaseSynced,
          accountsSynced: writeOutcome.accountsSynced,
          message,
          meta,
          database,
          snapshot: targetSnapshot
        }
      };
    });

    res.status(result.status).json(result.payload);
  });

  app.post('/api/autosave', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      patch?: AppSnapshot;
      fullSnapshot?: AppSnapshot;
      savedBy?: string;
      actionLabel?: string;
      deletedIdsByKey?: Record<string, string[]>;
      replaceKeys?: string[];
      clientId?: string;
    };

    const hasPatch = body.patch && typeof body.patch === 'object';
    const hasFull = body.fullSnapshot && typeof body.fullSnapshot === 'object';
    if (!hasPatch && !hasFull) {
      res.status(400).json({
        success: false,
        message: 'Payload pembaruan otomatis tidak valid.'
      });
      return;
    }

    const result = await enqueueWrite(async () => {
      const store = await readStoreAsync();
      const existingServerSnapshot = store.publishedSnapshot || store.draftSnapshot;
      if (!existingServerSnapshot && !hasFull) {
        return {
          status: 409,
          payload: {
            success: false,
            needsFullSnapshot: true,
            message: 'Server memerlukan snapshot lengkap untuk menyinkronkan perubahan.'
          }
        };
      }

      const baseSnapshot: AppSnapshot = {
        ...(existingServerSnapshot || body.fullSnapshot || {})
      };
      const replaceSet = new Set(Array.isArray(body.replaceKeys) ? body.replaceKeys : []);
      const deletedMap = body.deletedIdsByKey || {};
      const patchSource = (hasPatch ? body.patch : body.fullSnapshot) || {};

      const nextSnapshot: AppSnapshot = { ...baseSnapshot };
      for (const [key, incomingVal] of Object.entries(patchSource)) {
        if (incomingVal === undefined) continue;
        if (Array.isArray(incomingVal) && Array.isArray(baseSnapshot[key]) && !replaceSet.has(key)) {
          nextSnapshot[key] = mergeCollectionById(
            key,
            baseSnapshot[key] as unknown[],
            incomingVal,
            Array.isArray(deletedMap[key]) ? deletedMap[key] : []
          );
        } else {
          nextSnapshot[key] = incomingVal;
        }
      }

      // Also prune any deletedIds even if patch omitted an array
      for (const [delKey, delIds] of Object.entries(deletedMap)) {
        if (Array.isArray(nextSnapshot[delKey]) && Array.isArray(delIds) && delIds.length > 0) {
          const delSet = new Set(delIds.map(String));
          nextSnapshot[delKey] = (nextSnapshot[delKey] as unknown[]).filter(
            (item) =>
              !(
                item &&
                typeof item === 'object' &&
                'id' in item &&
                delSet.has(String((item as { id: unknown }).id))
              )
          );
        }
      }

      const now = new Date().toISOString();
      const nextVersion = store.publishedVersion + 1;
      const author = (body.savedBy || 'Pengguna').trim();
      const actionLabel = (body.actionLabel || 'Simpan & Update Otomatis').trim();
      const summary = extractSummary(nextSnapshot);

      const historyEntry: PublishHistoryEntry = {
        version: nextVersion,
        publishedAt: now,
        publishedBy: author,
        note: actionLabel,
        summary
      };

      // Only deduplicate identical rapid double-submits within 3 seconds; record all distinct updates
      const existingHistory = [...store.history];
      const latestHistory = existingHistory[0];
      const isDuplicateBurst =
        latestHistory &&
        latestHistory.publishedBy === author &&
        latestHistory.note === actionLabel &&
        Math.abs(new Date(now).getTime() - new Date(latestHistory.publishedAt).getTime()) < 3_000;

      const nextHistory = isDuplicateBurst
        ? [historyEntry, ...existingHistory.slice(1)].slice(0, 50)
        : [historyEntry, ...existingHistory].slice(0, 50);

      const updatedStore: PersistedStore = {
        ...store,
        publishedVersion: nextVersion,
        lastPublishedAt: now,
        publishedBy: author,
        publishNote: actionLabel,
        draftVersion: Math.max(store.draftVersion + 1, nextVersion),
        lastDraftSavedAt: now,
        draftSavedBy: author,
        lastActionLabel: actionLabel,
        publishedSnapshot: nextSnapshot,
        draftSnapshot: nextSnapshot,
        history: nextHistory
      };

      const deletedUserIds = Array.isArray(deletedMap.users) ? deletedMap.users.map(String) : [];
      lastKnownRemoteSignature = `${updatedStore.storeId}:${updatedStore.publishedVersion}:${now}`;
      const writeOutcome = await writeStoreAsync(
        updatedStore,
        {
          storeId: updatedStore.storeId,
          version: nextVersion,
          actionLabel,
          savedBy: author,
          summary,
          timestamp: now
        },
        deletedUserIds,
        deletedMap
      );

      const connectedClients = getConnectedClientsCount();
      const meta = buildMeta(updatedStore, connectedClients);
      const database = buildDatabaseHealth();

      broadcastRealtime({
        type: 'snapshot:updated',
        meta,
        database,
        snapshot: nextSnapshot,
        sourceClientId: body.clientId || req.header('x-client-id') || null,
        actionLabel,
        savedBy: author,
        timestamp: now,
        connectedClients
      });

      return {
        status: 200,
        payload: {
          success: true,
          cloudSynced: writeOutcome.supabaseSynced,
          message: writeOutcome.supabaseSynced
            ? `Tersimpan & tersinkron otomatis ke Supabase Cloud (v${nextVersion}).`
            : `Tersimpan otomatis di cache server lokal (v${nextVersion}).`,
          meta,
          database,
          snapshot: nextSnapshot
        }
      };
    });

    res.status(result.status).json(result.payload);
  });

  app.post('/api/draft/save', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      snapshot?: AppSnapshot;
      savedBy?: string;
    };

    if (!body.snapshot || typeof body.snapshot !== 'object') {
      res.status(400).json({
        success: false,
        message: 'Payload snapshot data tidak valid.'
      });
      return;
    }

    const updatedStore = await enqueueWrite(async () => {
      const store = await readStoreAsync();
      const now = new Date().toISOString();
      const nextStore: PersistedStore = {
        ...store,
        draftVersion: store.draftVersion + 1,
        lastDraftSavedAt: now,
        draftSavedBy: body.savedBy || 'Pengelola',
        draftSnapshot: body.snapshot!
      };
      await writeStoreAsync(nextStore);
      return nextStore;
    });

    res.json({
      success: true,
      message: 'Draft perubahan berhasil disimpan ke server.',
      meta: buildMeta(updatedStore, getConnectedClientsCount())
    });
  });

  app.post('/api/publish', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      snapshot?: AppSnapshot;
      publishedBy?: string;
      note?: string;
      clientId?: string;
    };

    const result = await enqueueWrite(async () => {
      const store = await readStoreAsync();
      const targetSnapshot =
        body.snapshot && typeof body.snapshot === 'object'
          ? body.snapshot
          : store.draftSnapshot;

      if (!targetSnapshot) {
        return {
          status: 400,
          payload: {
            success: false,
            message: 'Tidak ada data perubahan yang dapat dipublish.'
          }
        };
      }

      const now = new Date().toISOString();
      const nextVersion = store.publishedVersion + 1;
      const author = (body.publishedBy || 'Pemilik Akun').trim();
      const note = (body.note || `Publikasi pembaruan sistem v${nextVersion}`).trim();
      const summary = extractSummary(targetSnapshot);

      const historyEntry: PublishHistoryEntry = {
        version: nextVersion,
        publishedAt: now,
        publishedBy: author,
        note,
        summary
      };

      const updatedStore: PersistedStore = {
        ...store,
        publishedVersion: nextVersion,
        lastPublishedAt: now,
        publishedBy: author,
        publishNote: note,
        draftVersion: Math.max(store.draftVersion + 1, nextVersion),
        lastDraftSavedAt: now,
        draftSavedBy: author,
        lastActionLabel: note,
        publishedSnapshot: targetSnapshot,
        draftSnapshot: targetSnapshot,
        history: [historyEntry, ...store.history].slice(0, 50)
      };

      lastKnownRemoteSignature = `${updatedStore.storeId}:${updatedStore.publishedVersion}:${now}`;
      await writeStoreAsync(updatedStore, {
        storeId: updatedStore.storeId,
        version: nextVersion,
        actionLabel: note,
        savedBy: author,
        summary,
        timestamp: now
      });

      const connectedClients = getConnectedClientsCount();
      const meta = buildMeta(updatedStore, connectedClients);

      broadcastRealtime({
        type: 'snapshot:updated',
        meta,
        database: buildDatabaseHealth(),
        snapshot: targetSnapshot,
        sourceClientId: body.clientId || req.header('x-client-id') || null,
        actionLabel: note,
        savedBy: author,
        timestamp: now,
        connectedClients
      });

      return {
        status: 200,
        payload: {
          success: true,
          message: `Aplikasi berhasil di-update & di-publish (Versi v${nextVersion}).`,
          meta,
          database: buildDatabaseHealth()
        }
      };
    });

    res.status(result.status).json(result.payload);
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      message: 'Endpoint API tidak ditemukan.'
    });
  });

  app.use(
    (
      err: Error & { status?: number; type?: string },
      _req: Request,
      res: Response,
      _next: express.NextFunction
    ) => {
      console.warn('Express middleware warning:', err.message || err);
      const statusCode = err.status || (err.type === 'entity.too.large' ? 413 : 500);
      res.status(statusCode).json({
        success: false,
        message:
          err.type === 'entity.too.large'
            ? 'Ukuran data melebihi batas unggahan server. Silakan perkecil ukuran gambar.'
            : err.message || 'Terjadi kesalahan pada server.'
      });
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
        ws: {
          server: httpServer,
          path: '/__vite_hmr'
        }
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Initial sync/seed check with Supabase and local cache on startup
  await readStoreAsync();
  if (fs.existsSync(STORE_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8')) as Partial<PersistedStore>;
      if (!raw.storeId) {
        writeLocalStore({ ...DEFAULT_STORE, ...raw, storeId: PROCESS_FALLBACK_STORE_ID });
      }
    } catch {
      // ignore read errors on startup check
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `TK Al Mishbah server running on http://0.0.0.0:${PORT} (Supabase: ${supabaseState})`
    );
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
