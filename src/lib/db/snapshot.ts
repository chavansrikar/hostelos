import type { PoolClient } from "pg";
import type {
  Announcement,
  AppNotification,
  AuditLog,
  Building,
  Campus,
  CanteenCategory,
  CanteenMenuItem,
  CanteenOrder,
  Complaint,
  CorrectionPatch,
  CorrectionRequest,
  DemoDb,
  Department,
  EmergencyEvent,
  EmergencyStatus,
  EmergencyType,
  ExitRequest,
  Floor,
  Guardian,
  Holiday,
  Hostel,
  Institution,
  Language,
  MaintenanceRequest,
  ManualVerificationPolicy,
  MovementEvent,
  MovementEventType,
  NotificationRules,
  NotificationType,
  PrintColorMode,
  PrintJob,
  PrintSides,
  Profile,
  ReasonCategory,
  RequestParticipant,
  ReturnEvidence,
  ReturnVerificationMethod,
  Role,
  Room,
  Settings,
  StaffMember,
  StaffRole,
  Student,
  UserPreferences,
  VisitorRecord,
  Warden,
  WardenMode,
  WardenResponsibility,
} from "@/lib/domain/types";
import { DEMO_DB_VERSION } from "@/lib/data/seed";

type Row = Record<string, unknown>;

const str = (v: unknown): string => (v == null ? "" : String(v));
const strOrNull = (v: unknown): string | null => (v == null ? null : String(v));
const iso = (v: unknown): string => {
  if (v == null) return new Date(0).toISOString();
  if (v instanceof Date) return v.toISOString();
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? String(v) : d.toISOString();
};
const isoOrNull = (v: unknown): string | null => (v == null ? null : iso(v));
const num = (v: unknown, fallback = 0): number => {
  if (v == null) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const numOrNull = (v: unknown): number | null => {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const bool = (v: unknown, fallback = false): boolean => (typeof v === "boolean" ? v : fallback);
const obj = (v: unknown): Row => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {});
const list = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => String(x)) : []);

const DEFAULT_RULES: NotificationRules = {
  overdueAlerts: true,
  pendingAlerts: true,
  emergencyAlerts: true,
  dailyDigest: false,
};

/**
 * One round-trip snapshot loader. Every subquery runs under the caller's
 * transaction role/RLS context, so the result is already scoped to what the
 * signed-in profile is allowed to read.
 */
export async function loadSnapshotFromClient(client: PoolClient): Promise<DemoDb | null> {
  const { rows } = await client.query<{ data: Row }>(SNAPSHOT_SQL);
  const data = obj(rows[0]?.data);
  return mapSnapshot(data);
}

export const SNAPSHOT_SQL = /* sql */ `
select jsonb_build_object(
  'institutions', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.institutions t), '[]'::jsonb),
  'campuses', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.campuses t), '[]'::jsonb),
  'departments', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.departments t), '[]'::jsonb),
  'holidays', coalesce((select jsonb_agg(to_jsonb(t) order by t.holiday_date, t.id) from public.institution_holidays t), '[]'::jsonb),
  'settings', coalesce((select jsonb_agg(to_jsonb(t)) from public.system_settings t), '[]'::jsonb),
  'profiles', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.profiles t), '[]'::jsonb),
  'preferences', coalesce((select jsonb_agg(to_jsonb(t) order by t.profile_id) from public.user_preferences t), '[]'::jsonb),
  'hostels', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.hostels t), '[]'::jsonb),
  'buildings', coalesce((select jsonb_agg(to_jsonb(t) order by t.hostel_id, t.name, t.id) from public.hostel_buildings t), '[]'::jsonb),
  'floors', coalesce((
    select jsonb_agg(to_jsonb(x) order by x.hostel_id, x.building_id, x.level, x.id)
    from (
      select f.*, b.hostel_id as hostel_id
        from public.hostel_floors f
        join public.hostel_buildings b on b.id = f.building_id
    ) x
  ), '[]'::jsonb),
  'rooms', coalesce((select jsonb_agg(to_jsonb(t) order by t.hostel_id, t.room_number, t.id) from public.hostel_rooms t), '[]'::jsonb),
  'wardens', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.wardens t), '[]'::jsonb),
  'hostelWardens', coalesce((select jsonb_agg(to_jsonb(t) order by t.warden_id, t.hostel_id) from public.hostel_wardens t), '[]'::jsonb),
  'students', coalesce((select jsonb_agg(to_jsonb(t) order by t.roll_no, t.id) from public.students t), '[]'::jsonb),
  'guardians', coalesce((select jsonb_agg(to_jsonb(t) order by t.student_id, t.created_at, t.id) from public.student_guardians t), '[]'::jsonb),
  'requests', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.exit_requests t), '[]'::jsonb),
  'requestMembers', coalesce((
    select jsonb_agg(to_jsonb(t) order by t.request_id, t.is_lead desc, t.added_at, t.student_id)
      from public.exit_request_members_view() t
  ), '[]'::jsonb),
  'events', coalesce((
    select jsonb_agg(to_jsonb(x) order by x.occurred_at, x.id)
    from (
      select e.*,
             coalesce(p.full_name,
               case e.actor_role
                 when 'system' then 'System'
                 when 'student' then 'Student'
                 when 'warden' then 'Warden'
                 else 'Staff'
               end) as actor_name
        from public.movement_events e
        left join public.profiles p on p.id = e.actor_profile_id
    ) x
  ), '[]'::jsonb),
  'corrections', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.correction_requests t), '[]'::jsonb),
  'audits', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.administrative_audit_logs t), '[]'::jsonb),
  'notifications', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.notifications t), '[]'::jsonb),
  'announcements', coalesce((select jsonb_agg(to_jsonb(t) order by t.published_at, t.id) from public.hostel_announcements t), '[]'::jsonb),
  'visitors', coalesce((select jsonb_agg(to_jsonb(t) order by t.check_in_at, t.id) from public.visitor_records t), '[]'::jsonb),
  'complaints', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.complaints t), '[]'::jsonb),
  'maintenance', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.maintenance_requests t), '[]'::jsonb),
  'emergencies', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.emergency_events t), '[]'::jsonb),
  'staff', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.staff_members t), '[]'::jsonb),
  'canteenMenu', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.canteen_menu_items t), '[]'::jsonb),
  'canteenOrders', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.canteen_orders t), '[]'::jsonb),
  'printJobs', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at, t.id) from public.print_jobs t), '[]'::jsonb)
) as data
`;

function mapInstitution(rows: Row[]): Institution | null {
  const r = rows[0];
  if (!r) return null;
  return {
    id: str(r.id),
    name: str(r.name),
    shortName: str(r.short_name),
    timezone: str(r.timezone) || "Asia/Kolkata",
    academicYear: str(r.academic_year),
    address: str(r.address),
  };
}

function mapSettings(rows: Row[]): Settings {
  const r = rows[0];
  if (!r) {
    return {
      graceMinutes: 15,
      maxActiveRequests: 1,
      emergencyRequiresApproval: true,
      retentionDays: 1095,
      approvalSlaMinutes: 60,
      emergencyEscalationMinutes: 10,
      returnReminderLeadMinutes: 30,
      notificationRules: { ...DEFAULT_RULES },
    };
  }
  const rules = obj(r.notification_rules);
  return {
    graceMinutes: num(r.grace_minutes, 15),
    maxActiveRequests: num(r.max_active_requests, 1),
    emergencyRequiresApproval: bool(r.emergency_requires_approval, true),
    retentionDays: num(r.retention_days, 1095),
    approvalSlaMinutes: num(r.approval_sla_minutes, 60),
    emergencyEscalationMinutes: num(r.emergency_escalation_minutes, 10),
    returnReminderLeadMinutes: num(r.return_reminder_lead_minutes, 30),
    notificationRules: {
      overdueAlerts: bool(rules.overdueAlerts, DEFAULT_RULES.overdueAlerts),
      pendingAlerts: bool(rules.pendingAlerts, DEFAULT_RULES.pendingAlerts),
      emergencyAlerts: bool(rules.emergencyAlerts, DEFAULT_RULES.emergencyAlerts),
      dailyDigest: bool(rules.dailyDigest, DEFAULT_RULES.dailyDigest),
    },
  };
}

/**
 * Correction patches are stored snake_case in Postgres (reason_text,
 * expected_return_at) and exposed camelCase to the UI. Tolerate camelCase keys
 * from legacy/seed rows as well.
 */
function mapCorrectionPatch(v: unknown): CorrectionPatch {
  const r = obj(v);
  const out: CorrectionPatch = {};
  if (typeof r.destination === "string" && r.destination.length > 0) out.destination = r.destination;
  const reason = r.reasonText ?? r.reason_text;
  if (typeof reason === "string" && reason.length > 0) out.reasonText = reason;
  const expected = r.expectedReturnAt ?? r.expected_return_at;
  if (typeof expected === "string" && expected.length > 0) out.expectedReturnAt = iso(expected);
  if (typeof r.notes === "string") out.notes = r.notes;
  return out;
}

function mapReturnEvidence(v: unknown, fallbackMethod: unknown): ReturnEvidence | null {
  const r = obj(v);
  if (Object.keys(r).length === 0) {
    const method = strOrNull(fallbackMethod);
    return method ? { location: null, method: method as ReturnVerificationMethod } : null;
  }
  const loc = r.location && typeof r.location === "object" ? obj(r.location) : null;
  const ev: ReturnEvidence = {
    method: (str(r.method) || str(fallbackMethod) || "legacy") as ReturnVerificationMethod,
    location: loc
      ? {
          latitude: num(loc.latitude),
          longitude: num(loc.longitude),
          accuracyM: num(loc.accuracyM),
          capturedAt: iso(loc.capturedAt),
          distanceM: numOrNull(loc.distanceM),
          radiusM: numOrNull(loc.radiusM),
          eligible: bool(loc.eligible, true),
          reason: (str(loc.reason) || "eligible") as NonNullable<ReturnEvidence["location"]>["reason"],
          submittedAt: iso(loc.submittedAt),
          attempt: num(loc.attempt, 1),
        }
      : null,
  };
  if (r.verifiedAt != null) ev.verifiedAt = iso(r.verifiedAt);
  if (r.verifiedBy != null) ev.verifiedBy = str(r.verifiedBy);
  if (r.verificationNote != null) ev.verificationNote = str(r.verificationNote);
  return ev;
}

export type SnapshotData = Row;

export function mapSnapshot(data: Row): DemoDb | null {
  const institution = mapInstitution(list(data.institutions));
  if (!institution) return null;

  const campuses: Campus[] = list(data.campuses).map((r) => ({
    id: str(r.id),
    institutionId: str(r.institution_id),
    name: str(r.name),
    address: str(r.address),
  }));

  const departments: Department[] = list(data.departments).map((r) => ({
    id: str(r.id),
    institutionId: str(r.institution_id),
    code: str(r.code),
    name: str(r.name),
  }));

  const holidays: Holiday[] = list(data.holidays).map((r) => ({
    id: str(r.id),
    name: str(r.name),
    date: str(r.holiday_date).slice(0, 10),
  }));

  const settings = mapSettings(list(data.settings));

  const profiles: Profile[] = list(data.profiles).map((r) => ({
    id: str(r.id),
    role: str(r.role) as Role,
    fullName: str(r.full_name),
    email: str(r.email),
    phone: str(r.phone),
    status: str(r.status) === "inactive" ? "inactive" : "active",
    createdAt: iso(r.created_at),
    avatarUrl: strOrNull(r.avatar_url),
  }));

  const preferences: Record<string, UserPreferences> = {};
  for (const r of list(data.preferences)) {
    preferences[str(r.profile_id)] = {
      language: (str(r.language) || "en") as Language,
      wardenMode: (str(r.warden_mode) || "easy") as WardenMode,
      largeText: bool(r.large_text),
      highContrast: bool(r.high_contrast),
      reducedMotion: bool(r.reduced_motion),
      voiceGuidance: bool(r.voice_guidance),
      audioFeedback: bool(r.audio_feedback),
      tutorialsSeen: strList(r.tutorials_seen),
    };
  }

  const hostels: Hostel[] = list(data.hostels).map((r) => ({
    id: str(r.id),
    campusId: str(r.campus_id),
    name: str(r.name),
    code: str(r.code),
    type: str(r.hostel_type) as Hostel["type"],
    capacity: num(r.capacity),
    address: str(r.address),
    status: str(r.status) === "archived" ? "archived" : "active",
    createdAt: iso(r.created_at),
    latitude: numOrNull(r.latitude),
    longitude: numOrNull(r.longitude),
    geofenceRadiusM: num(r.geofence_radius_m, 250),
    accuracyThresholdM: num(r.accuracy_threshold_m, 150),
    freshnessThresholdS: num(r.freshness_threshold_s, 300),
    manualVerificationPolicy: (str(r.manual_verification_policy) || "allow_with_reason") as ManualVerificationPolicy,
  }));

  const buildings: Building[] = list(data.buildings).map((r) => ({
    id: str(r.id),
    hostelId: str(r.hostel_id),
    name: str(r.name),
  }));

  const floors: Floor[] = list(data.floors).map((r) => ({
    id: str(r.id),
    hostelId: str(r.hostel_id),
    buildingId: str(r.building_id),
    name: str(r.name),
    level: num(r.level),
  }));

  const rooms: Room[] = list(data.rooms).map((r) => ({
    id: str(r.id),
    hostelId: str(r.hostel_id),
    buildingId: str(r.building_id),
    floorId: str(r.floor_id),
    number: str(r.room_number),
    capacity: num(r.capacity),
    roomType: str(r.room_type),
  }));
  // hostel_buildings.hostel_id exists, but rooms need building relation when
  // the room row does not carry it; derive from floor → building.
  const floorById = new Map(floors.map((f) => [f.id, f]));
  for (const room of rooms) {
    const floor = floorById.get(room.floorId);
    if (floor) room.buildingId = floor.buildingId;
  }

  const guardianRows = list(data.guardians);
  const guardianByStudent = new Map<string, Guardian>();
  for (const r of guardianRows) {
    const sid = str(r.student_id);
    if (guardianByStudent.has(sid)) continue;
    guardianByStudent.set(sid, {
      name: str(r.name),
      relation: str(r.relation),
      phone: str(r.phone),
      consentToNotify: bool(r.consent_to_notify),
    });
  }

  const students: Student[] = list(data.students).map((r) => {
    const id = str(r.id);
    return {
      id,
      profileId: str(r.profile_id),
      rollNo: str(r.roll_no),
      departmentId: str(r.department_id),
      year: num(r.academic_year, 1),
      hostelId: str(r.hostel_id),
      roomId: strOrNull(r.room_id),
      status: str(r.status) === "inactive" ? "inactive" : "active",
      joinedAt: iso(r.joined_at),
      guardian: guardianByStudent.get(id) ?? null,
    };
  });

  const wardenHostels = new Map<string, string[]>();
  for (const r of list(data.hostelWardens)) {
    const wid = str(r.warden_id);
    const list_ = wardenHostels.get(wid) ?? [];
    list_.push(str(r.hostel_id));
    wardenHostels.set(wid, list_);
  }

  const wardens: Warden[] = list(data.wardens).map((r) => {
    const id = str(r.id);
    const responsibilities: WardenResponsibility[] = [];
    const rawResp = r.responsibilities;
    if (Array.isArray(rawResp)) {
      for (const item of rawResp) {
        const o = obj(item);
        const floorsList = strList(o.floors);
        if (o.hostelId && floorsList.length > 0) {
          responsibilities.push({ hostelId: str(o.hostelId), floors: floorsList });
        }
      }
    }
    const warden: Warden = {
      id,
      profileId: str(r.profile_id),
      employeeId: str(r.employee_id),
      status: str(r.status) === "inactive" ? "inactive" : "active",
      hostelIds: wardenHostels.get(id) ?? [],
      trainingCompleted: bool(r.training_completed),
      createdAt: iso(r.created_at),
    };
    if (responsibilities.length > 0) warden.responsibilities = responsibilities;
    return warden;
  });

  const requests: ExitRequest[] = list(data.requests).map((r) => {
    const req: ExitRequest = {
      id: str(r.id),
      studentId: str(r.student_id),
      hostelId: str(r.hostel_id),
      destination: str(r.destination),
      reasonCategory: (str(r.reason_category) || "other") as ReasonCategory,
      academicSubcategory: (strOrNull(r.academic_subcategory) as ExitRequest["academicSubcategory"]) ?? null,
      reasonText: str(r.reason_text),
      expectedReturnAt: iso(r.expected_return_at),
      notes: str(r.notes),
      hasPhotoEvidence: bool(r.has_photo_evidence),
      isEmergency: bool(r.is_emergency),
      returnEvidence: mapReturnEvidence(r.return_evidence, r.return_verified_method),
      state: str(r.state) as ExitRequest["state"],
      version: num(r.version, 1),
      createdAt: iso(r.created_at),
      updatedAt: iso(r.updated_at),
      submittedAt: isoOrNull(r.submitted_at),
      decidedAt: isoOrNull(r.decided_at),
      decidedBy: strOrNull(r.decided_by),
      decisionNote: strOrNull(r.decision_note),
      exitedAt: isoOrNull(r.exited_at),
      exitedVerifiedBy: strOrNull(r.exited_verified_by),
      returnConfirmedAt: isoOrNull(r.return_confirmed_at),
      returnedAt: isoOrNull(r.returned_at),
      returnVerifiedBy: strOrNull(r.return_verified_by),
      overdueFlaggedAt: isoOrNull(r.overdue_flagged_at),
      cancelledAt: isoOrNull(r.cancelled_at),
      cancelReason: strOrNull(r.cancel_reason),
      clarificationNote: strOrNull(r.clarification_note),
      clarificationRequestedAt: isoOrNull(r.clarification_requested_at),
      correctedFields: mapCorrectionPatch(r.corrected_fields),
    };
    return req;
  });

  // Group membership: attach `participants` to each request (lead first). The
  // security-definer view provides fresh names/roll/room even for students who
  // cannot select other students' profiles under RLS. Fall back to lead-only.
  const profileNameById = new Map<string, string>();
  for (const p of profiles) profileNameById.set(p.id, p.fullName);
  const roomNumberById = new Map<string, string>();
  for (const room of rooms) roomNumberById.set(room.id, room.number);
  const studentById = new Map(students.map((s) => [s.id, s]));
  const membersByRequest = new Map<string, RequestParticipant[]>();
  for (const r of list(data.requestMembers)) {
    const requestId = str(r.request_id);
    const studentId = str(r.student_id);
    if (!requestId || !studentId) continue;
    const member: RequestParticipant = {
      studentId,
      fullName: str(r.full_name) || "Student",
      rollNo: str(r.roll_no) || "—",
      roomNumber: str(r.room_number),
      isLead: bool(r.is_lead),
    };
    const arr = membersByRequest.get(requestId) ?? [];
    arr.push(member);
    membersByRequest.set(requestId, arr);
  }
  const leadParticipant = (req: ExitRequest): RequestParticipant => {
    const student = studentById.get(req.studentId);
    return {
      studentId: req.studentId,
      fullName: profileNameById.get(student?.profileId ?? "") ?? "Student",
      rollNo: student?.rollNo ?? "—",
      roomNumber: student?.roomId ? roomNumberById.get(student.roomId) ?? "" : "",
      isLead: true,
    };
  };
  for (const req of requests) {
    const members = membersByRequest.get(req.id);
    if (!members || members.length === 0) {
      req.participants = [leadParticipant(req)];
      continue;
    }
    const leadMember =
      members.find((m) => m.studentId === req.studentId) ??
      members.find((m) => m.isLead);
    const lead: RequestParticipant = { ...(leadMember ?? leadParticipant(req)), isLead: true };
    const ordered: RequestParticipant[] = [lead];
    for (const member of members) {
      if (member.studentId === lead.studentId) continue;
      ordered.push({ ...member, isLead: false });
    }
    req.participants = ordered;
  }

  const events: MovementEvent[] = list(data.events).map((r) => ({
    id: str(r.id),
    requestId: str(r.request_id),
    studentId: str(r.student_id),
    hostelId: str(r.hostel_id),
    type: str(r.event_type) as MovementEventType,
    actorProfileId: strOrNull(r.actor_profile_id),
    actorRole: (str(r.actor_role) || "system") as MovementEvent["actorRole"],
    actorName: str(r.actor_name) || "System",
    occurredAt: iso(r.occurred_at),
    note: strOrNull(r.note),
    metadata: obj(r.metadata),
  }));

  const corrections: CorrectionRequest[] = list(data.corrections).map((r) => ({
    id: str(r.id),
    requestId: str(r.request_id),
    requestedBy: str(r.requested_by),
    reason: str(r.reason),
    proposedChanges: mapCorrectionPatch(r.proposed_changes),
    status: str(r.status) as CorrectionRequest["status"],
    reviewedBy: strOrNull(r.reviewed_by),
    reviewedAt: isoOrNull(r.reviewed_at),
    reviewNote: strOrNull(r.review_note),
    createdAt: iso(r.created_at),
  }));

  let auditSeq = 0;
  const auditLogs: AuditLog[] = list(data.audits).map((r) => {
    const idNum = num(r.id, 0);
    if (idNum > auditSeq) auditSeq = idNum;
    return {
      id: String(r.id),
      actorProfileId: strOrNull(r.actor_profile_id),
      actorRole: str(r.actor_role) || "system",
      actorName: str(r.actor_name) || "System",
      action: str(r.action),
      entityType: str(r.entity_type),
      entityId: str(r.entity_id),
      summary: str(r.summary),
      metadata: obj(r.metadata),
      createdAt: iso(r.created_at),
    };
  });

  const notifications: AppNotification[] = list(data.notifications).map((r) => ({
    id: str(r.id),
    recipientProfileId: str(r.recipient_profile_id),
    type: str(r.type) as NotificationType,
    title: str(r.title),
    body: str(r.body),
    link: strOrNull(r.link),
    hostelId: strOrNull(r.hostel_id),
    requestId: strOrNull(r.request_id),
    readAt: isoOrNull(r.read_at),
    createdAt: iso(r.created_at),
  }));

  const announcements: Announcement[] = list(data.announcements).map((r) => ({
    id: str(r.id),
    hostelId: strOrNull(r.hostel_id),
    title: str(r.title),
    body: str(r.body),
    createdBy: str(r.created_by),
    createdAt: iso(r.published_at ?? r.created_at),
    pinned: bool(r.pinned),
  }));

  const visitors: VisitorRecord[] = list(data.visitors).map((r) => ({
    id: str(r.id),
    hostelId: str(r.hostel_id),
    studentId: str(r.student_id),
    visitorName: str(r.visitor_name),
    relation: str(r.relation),
    purpose: str(r.purpose),
    checkInAt: iso(r.check_in_at),
    checkOutAt: isoOrNull(r.check_out_at),
  }));

  const complaints: Complaint[] = list(data.complaints).map((r) => {
    const rawStatus = str(r.status);
    const status: Complaint["status"] = rawStatus === "in_review" ? "in_review" : rawStatus === "open" ? "open" : "resolved";
    return {
      id: str(r.id),
      studentId: str(r.student_id),
      hostelId: str(r.hostel_id),
      category: str(r.category),
      title: str(r.title),
      description: str(r.description),
      status,
      createdAt: iso(r.created_at),
    };
  });

  const maintenance: MaintenanceRequest[] = list(data.maintenance).map((r) => ({
    id: str(r.id),
    hostelId: str(r.hostel_id),
    roomId: strOrNull(r.room_id),
    title: str(r.title),
    description: str(r.description),
    priority: (str(r.priority) || "medium") as MaintenanceRequest["priority"],
    status: (str(r.status) || "open") as MaintenanceRequest["status"],
    createdAt: iso(r.created_at),
  }));

  const emergencyEvents: EmergencyEvent[] = list(data.emergencies).map((r) => ({
    id: str(r.id),
    studentId: str(r.student_id),
    hostelId: str(r.hostel_id),
    type: (str(r.emergency_type) || "contact_warden") as EmergencyType,
    note: str(r.note),
    status: (str(r.status) || "open") as EmergencyStatus,
    createdAt: iso(r.created_at),
    acknowledgedAt: isoOrNull(r.acknowledged_at),
    acknowledgedBy: strOrNull(r.acknowledged_by),
    resolvedAt: isoOrNull(r.resolved_at),
    resolvedBy: strOrNull(r.resolved_by),
    resolutionNote: strOrNull(r.resolution_note),
    escalatedAt: isoOrNull(r.escalated_at),
    source: "student-app",
  }));

  const staff: StaffMember[] = list(data.staff).map((r) => ({
    id: str(r.id),
    hostelId: str(r.hostel_id),
    fullName: str(r.full_name),
    role: (str(r.role) || "caretaker") as StaffRole,
    employeeId: str(r.employee_id),
    phone: str(r.phone),
    status: str(r.status) === "inactive" ? "inactive" : "active",
    createdAt: iso(r.created_at),
  }));

  const canteenMenu: CanteenMenuItem[] = list(data.canteenMenu).map((r) => ({
    id: str(r.id),
    name: str(r.name),
    category: (str(r.category) || "snacks") as CanteenCategory,
    price: num(r.price, 0),
    vegetarian: bool(r.vegetarian, true),
    available: bool(r.available, true),
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  }));

  const canteenOrders: CanteenOrder[] = list(data.canteenOrders).map((r) => {
    const rawLines = Array.isArray(r.lines) ? r.lines : [];
    const lines = rawLines.map((entry) => {
      const l = obj(entry);
      return {
        menuItemId: str(l.menuItemId ?? l.menu_item_id),
        name: str(l.name),
        price: num(l.price, 0),
        quantity: num(l.quantity, 1),
      };
    });
    return {
      id: str(r.id),
      code: str(r.code),
      orderedBy: str(r.ordered_by),
      hostelId: strOrNull(r.hostel_id),
      lines,
      total: num(r.total, 0),
      status: (str(r.status) || "placed") as CanteenOrder["status"],
      note: str(r.note),
      createdAt: iso(r.created_at),
      updatedAt: iso(r.updated_at),
      statusUpdatedBy: strOrNull(r.status_updated_by),
    };
  });

  const printJobs: PrintJob[] = list(data.printJobs).map((r) => ({
    id: str(r.id),
    code: str(r.code),
    submittedBy: str(r.submitted_by),
    hostelId: strOrNull(r.hostel_id),
    fileName: str(r.file_name),
    pages: num(r.pages, 1),
    copies: num(r.copies, 1),
    colorMode: (str(r.color_mode) || "bw") as PrintColorMode,
    sides: (str(r.sides) || "single") as PrintSides,
    notes: str(r.notes),
    unitPrice: num(r.unit_price, 0),
    total: num(r.total, 0),
    status: (str(r.status) || "submitted") as PrintJob["status"],
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
    statusUpdatedBy: strOrNull(r.status_updated_by),
  }));

  return {
    version: DEMO_DB_VERSION,
    seededAt: iso(list(data.institutions)[0]?.created_at ?? new Date().toISOString()),
    institution,
    campuses,
    departments,
    holidays,
    settings,
    profiles,
    preferences,
    hostels,
    buildings,
    floors,
    rooms,
    students,
    wardens,
    requests,
    emergencyEvents,
    events,
    notifications,
    auditLogs,
    corrections,
    announcements,
    complaints,
    maintenance,
    visitors,
    staff,
    canteenMenu,
    canteenOrders,
    printJobs,
    auditSeq,
  };
}
