import type { ExitRequestState } from "./workflow";

export type Role = "super_admin" | "warden" | "student";
export type Language = "en" | "te" | "hi";
export type Tone =
  | "neutral"
  | "brand"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "violet";

export type ReasonCategory =
  | "medical"
  | "personal"
  | "family"
  | "shopping"
  | "academic"
  | "official"
  | "other";

export const REASON_CATEGORIES: ReasonCategory[] = [
  "medical",
  "personal",
  "family",
  "shopping",
  "academic",
  "official",
  "other",
];

export type HostelType = "boys" | "girls" | "pg" | "staff";
export type EntityStatus = "active" | "inactive";
export type HostelStatus = "active" | "archived";
export type WardenMode = "easy" | "advanced";

export interface Institution {
  id: string;
  name: string;
  shortName: string;
  timezone: string;
  academicYear: string;
  address: string;
}

export interface Campus {
  id: string;
  institutionId: string;
  name: string;
  address: string;
}

export interface Department {
  id: string;
  institutionId: string;
  code: string;
  name: string;
}

export interface Holiday {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD (institution timezone)
}

export interface NotificationRules {
  overdueAlerts: boolean;
  pendingAlerts: boolean;
  emergencyAlerts: boolean;
  dailyDigest: boolean;
}

export interface Settings {
  graceMinutes: number;
  maxActiveRequests: number;
  emergencyRequiresApproval: boolean;
  retentionDays: number;
  approvalSlaMinutes: number;
  notificationRules: NotificationRules;
}

export interface Profile {
  id: string;
  role: Role;
  fullName: string;
  email: string;
  phone: string;
  status: EntityStatus;
  createdAt: string;
}

export interface UserPreferences {
  language: Language;
  wardenMode: WardenMode;
  largeText: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
  voiceGuidance: boolean;
  audioFeedback: boolean;
  tutorialsSeen: string[];
}

export interface Hostel {
  id: string;
  campusId: string;
  name: string;
  code: string;
  type: HostelType;
  capacity: number;
  address: string;
  status: HostelStatus;
  createdAt: string;
}

export interface Building {
  id: string;
  hostelId: string;
  name: string;
}

export interface Floor {
  id: string;
  hostelId: string;
  buildingId: string;
  name: string;
  level: number;
}

export interface Room {
  id: string;
  hostelId: string;
  buildingId: string;
  floorId: string;
  number: string;
  capacity: number;
  roomType: string;
}

export interface Guardian {
  name: string;
  relation: string;
  phone: string;
  consentToNotify: boolean;
}

export interface Student {
  id: string;
  profileId: string;
  rollNo: string;
  departmentId: string;
  year: number;
  hostelId: string;
  roomId: string | null;
  status: EntityStatus;
  joinedAt: string;
  guardian: Guardian | null;
}

export interface Warden {
  id: string;
  profileId: string;
  employeeId: string;
  status: EntityStatus;
  hostelIds: string[];
  trainingCompleted: boolean;
  createdAt: string;
}

/** Audited overlay; never replaces original history. All keys optional. */
export interface CorrectionPatch {
  destination?: string;
  reasonText?: string;
  expectedReturnAt?: string;
  notes?: string;
}

export interface ExitRequest {
  id: string;
  studentId: string;
  hostelId: string;
  destination: string;
  reasonCategory: ReasonCategory;
  reasonText: string;
  expectedReturnAt: string;
  notes: string;
  hasPhotoEvidence: boolean;
  isEmergency: boolean;
  state: ExitRequestState;
  version: number;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  decidedAt: string | null;
  decidedBy: string | null;
  decisionNote: string | null;
  exitedAt: string | null;
  exitedVerifiedBy: string | null;
  returnConfirmedAt: string | null;
  returnedAt: string | null;
  returnVerifiedBy: string | null;
  overdueFlaggedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  clarificationNote: string | null;
  clarificationRequestedAt: string | null;
  correctedFields: CorrectionPatch;
}

export type MovementEventType =
  | "EXIT_VERIFIED"
  | "RETURN_VERIFIED"
  | "RETURN_CONFIRMED"
  | "OVERDUE_FLAGGED"
  | "EMERGENCY_REPORTED";

export interface MovementEvent {
  id: string;
  requestId: string;
  studentId: string;
  hostelId: string;
  type: MovementEventType;
  actorProfileId: string | null;
  actorRole: "warden" | "student" | "super_admin" | "system";
  actorName: string;
  occurredAt: string;
  note: string | null;
  metadata: Record<string, unknown>;
}

export type NotificationType =
  | "request_submitted"
  | "request_approved"
  | "request_rejected"
  | "request_clarification"
  | "request_cancelled"
  | "request_resubmitted"
  | "exit_verified"
  | "return_confirmed"
  | "return_verified"
  | "overdue_alert"
  | "overdue_student"
  | "emergency"
  | "correction"
  | "admin"
  | "announcement";

export interface AppNotification {
  id: string;
  recipientProfileId: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  hostelId: string | null;
  requestId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorProfileId: string | null;
  actorRole: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export type CorrectionStatus = "pending" | "approved" | "rejected";

export interface CorrectionRequest {
  id: string;
  requestId: string;
  requestedBy: string;
  reason: string;
  proposedChanges: CorrectionPatch;
  status: CorrectionStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
}

export interface Announcement {
  id: string;
  hostelId: string | null;
  title: string;
  body: string;
  createdBy: string;
  createdAt: string;
  pinned: boolean;
}

export interface Complaint {
  id: string;
  studentId: string;
  hostelId: string;
  category: string;
  title: string;
  description: string;
  status: "open" | "in_review" | "resolved";
  createdAt: string;
}

export interface MaintenanceRequest {
  id: string;
  hostelId: string;
  roomId: string | null;
  title: string;
  description: string;
  priority: "low" | "medium" | "high";
  status: "open" | "assigned" | "in_progress" | "resolved";
  createdAt: string;
}

export interface VisitorRecord {
  id: string;
  hostelId: string;
  studentId: string;
  visitorName: string;
  relation: string;
  purpose: string;
  checkInAt: string;
  checkOutAt: string | null;
}

/** Full data snapshot used by the UI. Mirrors the Supabase tables (camelCased). */
export interface DemoDb {
  version: number;
  seededAt: string;
  institution: Institution;
  campuses: Campus[];
  departments: Department[];
  holidays: Holiday[];
  settings: Settings;
  profiles: Profile[];
  preferences: Record<string, UserPreferences>;
  hostels: Hostel[];
  buildings: Building[];
  floors: Floor[];
  rooms: Room[];
  students: Student[];
  wardens: Warden[];
  requests: ExitRequest[];
  events: MovementEvent[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  corrections: CorrectionRequest[];
  announcements: Announcement[];
  complaints: Complaint[];
  maintenance: MaintenanceRequest[];
  visitors: VisitorRecord[];
  auditSeq: number;
}

export interface ClientSession {
  profileId: string;
  signedInAt: string;
}
