import type { PoolClient } from "pg";
import type { CorrectionPatch, DemoDb, ExitRequest, ReturnEvidence } from "@/lib/domain/types";
import { hashPassword } from "./auth";
import { seedUuid } from "./ids";

type Row = Record<string, unknown>;

/**
 * Demo/pilot seed for Neon. Converts the deterministic demo database into
 * relational rows with deterministic UUIDs (seedUuid) and loads them in one
 * transaction using batched jsonb_populate_recordset inserts.
 *
 * NOTE: the rows loaded here are fiction and must remain visibly labelled as
 * DEMO DATA in the UI. Real institutional onboarding uses the admin RPCs and
 * never this script.
 */

const TABLES = [
  "app_sessions",
  "app_users",
  "emergency_events",
  "maintenance_requests",
  "complaints",
  "visitor_records",
  "hostel_announcements",
  "notifications",
  "administrative_audit_logs",
  "correction_requests",
  "movement_events",
  "exit_requests",
  "student_guardians",
  "students",
  "hostel_wardens",
  "wardens",
  "hostel_rooms",
  "hostel_floors",
  "hostel_buildings",
  "hostels",
  "user_preferences",
  "profiles",
  "institution_holidays",
  "departments",
  "campuses",
  "system_settings",
  "institutions",
] as const;

const U = seedUuid;

/** Correction patches are stored snake_case in Postgres (see 0007_correction_keys.sql). */
function snakeCorrectionPatch(patch: CorrectionPatch | null | undefined): Row {
  const out: Row = {};
  if (!patch) return out;
  if (patch.destination !== undefined) out.destination = patch.destination;
  if (patch.reasonText !== undefined) out.reason_text = patch.reasonText;
  if (patch.expectedReturnAt !== undefined) out.expected_return_at = patch.expectedReturnAt;
  if (patch.notes !== undefined) out.notes = patch.notes;
  return out;
}

function mapReturnEvidence(ev: ReturnEvidence | null | undefined): { evidence: Row | null; method: string | null; note: string | null } {
  if (!ev) return { evidence: null, method: null, note: null };
  const evidence: Row = {
    method: ev.method,
    location: ev.location ?? null,
  };
  if (ev.verifiedAt) evidence.verifiedAt = ev.verifiedAt;
  if (ev.verifiedBy) evidence.verifiedBy = ev.verifiedBy;
  if (ev.verificationNote !== undefined) evidence.verificationNote = ev.verificationNote ?? null;
  return {
    evidence,
    method: ev.method ?? null,
    note: ev.verificationNote ?? null,
  };
}

export function buildSeedRows(db: DemoDb): Record<string, Row[]> {
  const rows: Record<string, Row[]> = {};

  rows.institutions = [
    {
      id: U(db.institution.id),
      name: db.institution.name,
      short_name: db.institution.shortName,
      timezone: db.institution.timezone,
      academic_year: db.institution.academicYear,
      address: db.institution.address,
      created_at: db.seededAt,
    },
  ];

  rows.campuses = db.campuses.map((c) => ({
    id: U(c.id),
    institution_id: U(c.institutionId),
    name: c.name,
    address: c.address,
  }));

  rows.departments = db.departments.map((d) => ({
    id: U(d.id),
    institution_id: U(d.institutionId),
    code: d.code,
    name: d.name,
  }));

  rows.institution_holidays = db.holidays.map((h) => ({
    id: U(h.id),
    institution_id: U(db.institution.id),
    name: h.name,
    holiday_date: h.date,
  }));

  rows.system_settings = [
    {
      institution_id: U(db.institution.id),
      grace_minutes: db.settings.graceMinutes,
      max_active_requests: db.settings.maxActiveRequests,
      emergency_requires_approval: db.settings.emergencyRequiresApproval,
      retention_days: db.settings.retentionDays,
      approval_sla_minutes: db.settings.approvalSlaMinutes,
      notification_rules: db.settings.notificationRules,
      emergency_escalation_minutes: db.settings.emergencyEscalationMinutes,
      return_reminder_lead_minutes: db.settings.returnReminderLeadMinutes,
    },
  ];

  rows.profiles = db.profiles.map((p) => ({
    id: U(p.id),
    role: p.role,
    full_name: p.fullName,
    email: p.email.toLowerCase(),
    phone: p.phone,
    status: p.status,
    avatar_url: p.avatarUrl ?? null,
    created_at: p.createdAt,
  }));

  rows.user_preferences = db.profiles.map((p) => {
    const pref = db.preferences[p.id];
    return {
      profile_id: U(p.id),
      language: pref?.language ?? "en",
      warden_mode: pref?.wardenMode ?? "easy",
      large_text: pref?.largeText ?? false,
      high_contrast: pref?.highContrast ?? false,
      reduced_motion: pref?.reducedMotion ?? false,
      voice_guidance: pref?.voiceGuidance ?? false,
      audio_feedback: pref?.audioFeedback ?? false,
      tutorials_seen: pref?.tutorialsSeen ?? [],
    };
  });

  rows.hostels = db.hostels.map((h) => ({
    id: U(h.id),
    campus_id: U(h.campusId),
    name: h.name,
    code: h.code,
    hostel_type: h.type,
    capacity: h.capacity,
    address: h.address,
    status: h.status,
    created_at: h.createdAt,
    latitude: h.latitude ?? null,
    longitude: h.longitude ?? null,
    geofence_radius_m: h.geofenceRadiusM ?? 250,
    accuracy_threshold_m: h.accuracyThresholdM ?? 150,
    freshness_threshold_s: h.freshnessThresholdS ?? 300,
    manual_verification_policy: h.manualVerificationPolicy ?? "allow_with_reason",
  }));

  rows.hostel_buildings = db.buildings.map((b) => ({
    id: U(b.id),
    hostel_id: U(b.hostelId),
    name: b.name,
  }));

  rows.hostel_floors = db.floors.map((f) => ({
    id: U(f.id),
    building_id: U(f.buildingId),
    name: f.name,
    level: f.level,
  }));

  rows.hostel_rooms = db.rooms.map((r) => ({
    id: U(r.id),
    hostel_id: U(r.hostelId),
    floor_id: U(r.floorId),
    room_number: r.number,
    capacity: r.capacity,
    room_type: r.roomType,
  }));

  rows.students = db.students.map((s) => ({
    id: U(s.id),
    profile_id: U(s.profileId),
    roll_no: s.rollNo,
    department_id: U(s.departmentId),
    academic_year: s.year,
    hostel_id: U(s.hostelId),
    room_id: s.roomId ? U(s.roomId) : null,
    status: s.status,
    joined_at: s.joinedAt,
  }));

  rows.student_guardians = db.students
    .filter((s) => s.guardian)
    .map((s) => ({
      id: U(`guardian:${s.id}`),
      student_id: U(s.id),
      name: s.guardian!.name,
      relation: s.guardian!.relation,
      phone: s.guardian!.phone,
      consent_to_notify: s.guardian!.consentToNotify,
    }));

  rows.wardens = db.wardens.map((w) => ({
    id: U(w.id),
    profile_id: U(w.profileId),
    employee_id: w.employeeId,
    status: w.status,
    training_completed: w.trainingCompleted,
    created_at: w.createdAt,
    responsibilities: (w.responsibilities ?? []).map((r) => ({
      hostelId: U(r.hostelId),
      floors: r.floors,
    })),
  }));

  rows.hostel_wardens = db.wardens.flatMap((w) =>
    w.hostelIds.map((hid) => ({ warden_id: U(w.id), hostel_id: U(hid) })),
  );

  function requestRow(r: ExitRequest): Row {
    const mapped = mapReturnEvidence(r.returnEvidence);
    return {
      id: U(r.id),
      student_id: U(r.studentId),
      hostel_id: U(r.hostelId),
      destination: r.destination,
      reason_category: r.reasonCategory,
      academic_subcategory: r.academicSubcategory ?? null,
      reason_text: r.reasonText,
      expected_return_at: r.expectedReturnAt,
      notes: r.notes,
      has_photo_evidence: r.hasPhotoEvidence,
      is_emergency: r.isEmergency,
      state: r.state,
      version: r.version,
      created_at: r.createdAt,
      updated_at: r.updatedAt,
      submitted_at: r.submittedAt,
      decided_at: r.decidedAt,
      decided_by: r.decidedBy ? U(r.decidedBy) : null,
      decision_note: r.decisionNote,
      exited_at: r.exitedAt,
      exited_verified_by: r.exitedVerifiedBy ? U(r.exitedVerifiedBy) : null,
      return_confirmed_at: r.returnConfirmedAt,
      returned_at: r.returnedAt,
      return_verified_by: r.returnVerifiedBy ? U(r.returnVerifiedBy) : null,
      overdue_flagged_at: r.overdueFlaggedAt,
      cancelled_at: r.cancelledAt,
      cancel_reason: r.cancelReason,
      clarification_note: r.clarificationNote,
      clarification_requested_at: r.clarificationRequestedAt,
      corrected_fields: snakeCorrectionPatch(r.correctedFields),
      return_evidence: mapped.evidence,
      return_verified_method: mapped.method,
      return_verification_note: mapped.note,
    };
  }
  rows.exit_requests = db.requests.map(requestRow);

  rows.movement_events = db.events.map((e) => ({
    id: U(e.id),
    request_id: U(e.requestId),
    student_id: U(e.studentId),
    hostel_id: U(e.hostelId),
    event_type: e.type,
    actor_profile_id: e.actorProfileId ? U(e.actorProfileId) : null,
    actor_role: e.actorRole,
    occurred_at: e.occurredAt,
    note: e.note,
    metadata: e.metadata ?? {},
  }));

  rows.notifications = db.notifications.map((n) => ({
    id: U(n.id),
    recipient_profile_id: U(n.recipientProfileId),
    type: n.type,
    title: n.title,
    body: n.body,
    link: n.link,
    hostel_id: n.hostelId ? U(n.hostelId) : null,
    request_id: n.requestId ? U(n.requestId) : null,
    read_at: n.readAt,
    created_at: n.createdAt,
  }));

  rows.administrative_audit_logs = db.auditLogs.map((a) => ({
    actor_profile_id: a.actorProfileId ? U(a.actorProfileId) : null,
    actor_role: a.actorRole,
    actor_name: a.actorName,
    action: a.action,
    entity_type: a.entityType,
    entity_id: U(a.entityId),
    summary: a.summary,
    metadata: a.metadata ?? {},
    created_at: a.createdAt,
  }));

  rows.correction_requests = db.corrections.map((c) => ({
    id: U(c.id),
    request_id: U(c.requestId),
    requested_by: U(c.requestedBy),
    reason: c.reason,
    proposed_changes: snakeCorrectionPatch(c.proposedChanges),
    status: c.status,
    reviewed_by: c.reviewedBy ? U(c.reviewedBy) : null,
    reviewed_at: c.reviewedAt,
    review_note: c.reviewNote,
    created_at: c.createdAt,
    updated_at: c.createdAt,
  }));

  rows.hostel_announcements = db.announcements.map((a) => ({
    id: U(a.id),
    hostel_id: a.hostelId ? U(a.hostelId) : null,
    title: a.title,
    body: a.body,
    created_by: U(a.createdBy),
    pinned: a.pinned,
    published_at: a.createdAt,
    created_at: a.createdAt,
  }));

  rows.visitor_records = db.visitors.map((v) => ({
    id: U(v.id),
    hostel_id: U(v.hostelId),
    student_id: U(v.studentId),
    visitor_name: v.visitorName,
    relation: v.relation,
    purpose: v.purpose,
    check_in_at: v.checkInAt,
    check_out_at: v.checkOutAt,
  }));

  rows.complaints = db.complaints.map((c) => ({
    id: U(c.id),
    hostel_id: U(c.hostelId),
    student_id: U(c.studentId),
    category: c.category,
    title: c.title,
    description: c.description,
    status: c.status,
    created_at: c.createdAt,
  }));

  const ownerProfile = db.profiles.find((p) => p.role === "super_admin") ?? db.profiles[0];
  rows.maintenance_requests = db.maintenance.map((m) => ({
    id: U(m.id),
    hostel_id: U(m.hostelId),
    room_id: m.roomId ? U(m.roomId) : null,
    raised_by: U(ownerProfile.id),
    title: m.title,
    description: m.description,
    priority: m.priority,
    status: m.status,
    created_at: m.createdAt,
  }));

  rows.emergency_events = db.emergencyEvents.map((e) => ({
    id: U(e.id),
    student_id: U(e.studentId),
    hostel_id: U(e.hostelId),
    emergency_type: e.type,
    note: e.note,
    status: e.status,
    created_at: e.createdAt,
    acknowledged_at: e.acknowledgedAt,
    acknowledged_by: e.acknowledgedBy ? U(e.acknowledgedBy) : null,
    resolved_at: e.resolvedAt,
    resolved_by: e.resolvedBy ? U(e.resolvedBy) : null,
    resolution_note: e.resolutionNote,
    escalated_at: e.escalatedAt,
    source: e.source ?? "student-app",
  }));

  return rows;
}

/** Explicit column lists (snake_case) for each table insert. */
const COLUMNS: Record<string, string[]> = {
  institutions: ["id", "name", "short_name", "timezone", "academic_year", "address", "created_at"],
  campuses: ["id", "institution_id", "name", "address"],
  departments: ["id", "institution_id", "code", "name"],
  institution_holidays: ["id", "institution_id", "name", "holiday_date"],
  system_settings: [
    "institution_id", "grace_minutes", "max_active_requests", "emergency_requires_approval",
    "retention_days", "approval_sla_minutes", "notification_rules",
    "emergency_escalation_minutes", "return_reminder_lead_minutes",
  ],
  profiles: ["id", "role", "full_name", "email", "phone", "status", "created_at"],
  user_preferences: [
    "profile_id", "language", "warden_mode", "large_text", "high_contrast",
    "reduced_motion", "voice_guidance", "audio_feedback", "tutorials_seen",
  ],
  hostels: [
    "id", "campus_id", "name", "code", "hostel_type", "capacity", "address", "status",
    "created_at", "latitude", "longitude", "geofence_radius_m", "accuracy_threshold_m",
    "freshness_threshold_s", "manual_verification_policy",
  ],
  hostel_buildings: ["id", "hostel_id", "name"],
  hostel_floors: ["id", "building_id", "name", "level"],
  hostel_rooms: ["id", "hostel_id", "floor_id", "room_number", "capacity", "room_type"],
  students: [
    "id", "profile_id", "roll_no", "department_id", "academic_year", "hostel_id",
    "room_id", "status", "joined_at",
  ],
  student_guardians: ["id", "student_id", "name", "relation", "phone", "consent_to_notify"],
  wardens: ["id", "profile_id", "employee_id", "status", "training_completed", "created_at", "responsibilities"],
  hostel_wardens: ["warden_id", "hostel_id"],
  exit_requests: [
    "id", "student_id", "hostel_id", "destination", "reason_category", "academic_subcategory",
    "reason_text", "expected_return_at", "notes", "has_photo_evidence", "is_emergency",
    "state", "version", "created_at", "updated_at", "submitted_at", "decided_at", "decided_by",
    "decision_note", "exited_at", "exited_verified_by", "return_confirmed_at", "returned_at",
    "return_verified_by", "overdue_flagged_at", "cancelled_at", "cancel_reason",
    "clarification_note", "clarification_requested_at", "corrected_fields",
    "return_evidence", "return_verified_method", "return_verification_note",
  ],
  movement_events: [
    "id", "request_id", "student_id", "hostel_id", "event_type", "actor_profile_id",
    "actor_role", "occurred_at", "note", "metadata",
  ],
  notifications: [
    "id", "recipient_profile_id", "type", "title", "body", "link", "hostel_id",
    "request_id", "read_at", "created_at",
  ],
  administrative_audit_logs: [
    "actor_profile_id", "actor_role", "actor_name", "action", "entity_type",
    "entity_id", "summary", "metadata", "created_at",
  ],
  correction_requests: [
    "id", "request_id", "requested_by", "reason", "proposed_changes", "status",
    "reviewed_by", "reviewed_at", "review_note", "created_at", "updated_at",
  ],
  hostel_announcements: ["id", "hostel_id", "title", "body", "created_by", "pinned", "published_at", "created_at"],
  visitor_records: [
    "id", "hostel_id", "student_id", "visitor_name", "relation", "purpose",
    "check_in_at", "check_out_at",
  ],
  complaints: ["id", "hostel_id", "student_id", "category", "title", "description", "status", "created_at"],
  maintenance_requests: [
    "id", "hostel_id", "room_id", "raised_by", "title", "description", "priority",
    "status", "created_at",
  ],
  emergency_events: [
    "id", "student_id", "hostel_id", "emergency_type", "note", "status", "created_at",
    "acknowledged_at", "acknowledged_by", "resolved_at", "resolved_by", "resolution_note",
    "escalated_at", "source",
  ],
  app_users: ["profile_id", "password_hash", "password_salt", "password_algo"],
};

async function insertRows(
  client: PoolClient,
  table: string,
  columns: string[],
  rows: Row[],
  conflictSql?: string,
): Promise<void> {
  if (rows.length === 0) return;
  const selectCols = columns.map((c) => `x.${c}`).join(", ");
  const sql =
    `insert into public.${table} (${columns.join(", ")}) ` +
    `select ${selectCols} from jsonb_populate_recordset(null::public.${table}, $1::jsonb) x` +
    (conflictSql ? ` ${conflictSql}` : "");
  await client.query(sql, [JSON.stringify(rows)]);
}

/** Truncate all application tables and load `db` as demo/pilot data. */
export async function seedNeonFromDemo(
  client: PoolClient,
  db: DemoDb,
  password: string,
): Promise<{ tables: Record<string, number> }> {
  const rows = buildSeedRows(db);

  // movement_events / administrative_audit_logs are append-only (guard triggers
  // also block TRUNCATE). This explicit demo-reset path temporarily disables
  // user triggers on those two tables inside the same transaction, then
  // re-enables them before inserting the fresh seed rows.
  const appendOnly = ["public.movement_events", "public.administrative_audit_logs"];
  for (const table of appendOnly) await client.query(`alter table ${table} disable trigger user`);
  await client.query(`truncate table ${TABLES.map((t) => `public.${t}`).join(", ")} restart identity cascade`);
  for (const table of appendOnly) await client.query(`alter table ${table} enable trigger user`);

  const order: string[] = [
    "institutions", "campuses", "departments", "institution_holidays", "system_settings",
    "profiles", "user_preferences", "hostels", "hostel_buildings", "hostel_floors",
    "hostel_rooms", "students", "student_guardians", "wardens", "hostel_wardens",
    "exit_requests", "movement_events", "correction_requests", "notifications",
    "hostel_announcements", "visitor_records", "complaints", "maintenance_requests",
    "emergency_events", "administrative_audit_logs",
  ];

  for (const table of order) {
    const conflict =
      table === "user_preferences"
        ? "on conflict (profile_id) do update set language = excluded.language, warden_mode = excluded.warden_mode, large_text = excluded.large_text, high_contrast = excluded.high_contrast, reduced_motion = excluded.reduced_motion, voice_guidance = excluded.voice_guidance, audio_feedback = excluded.audio_feedback, tutorials_seen = excluded.tutorials_seen, updated_at = now()"
        : undefined;
    await insertRows(client, table, COLUMNS[table], rows[table] ?? [], conflict);
  }

  // Sign-in credentials: one scrypt hash per profile (seeded demo password).
  const appUsers: Row[] = [];
  for (const p of db.profiles) {
    const { hash, salt, algo } = hashPassword(password);
    appUsers.push({
      profile_id: U(p.id),
      password_hash: hash,
      password_salt: salt,
      password_algo: algo,
    });
  }
  await insertRows(client, "app_users", COLUMNS.app_users, appUsers);

  const counts: Record<string, number> = {};
  for (const table of [...order, "app_users"]) counts[table] = (rows[table] ?? []).length + (table === "app_users" ? appUsers.length : 0);
  return { tables: counts };
}
