import type { ExitRequestState } from "./workflow";

export type Role = "super_admin" | "warden" | "student" | "monitor";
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
  | "college"
  | "library"
  | "lab"
  | "exam"
  | "other";

export const REASON_CATEGORIES: ReasonCategory[] = [
  "medical",
  "personal",
  "family",
  "shopping",
  "academic",
  "official",
  "college",
  "library",
  "lab",
  "exam",
  "other",
];

/** Sub-categories used when the reason category is academic. */
export type AcademicSubcategory =
  | "classes"
  | "project"
  | "internship"
  | "workshop"
  | "exam"
  | "faculty"
  | "library_research";

export const ACADEMIC_SUBCATEGORIES: AcademicSubcategory[] = [
  "classes",
  "project",
  "internship",
  "workshop",
  "exam",
  "faculty",
  "library_research",
];

/** Categories treated as academic for analytics (academic vs personal split). */
export const ACADEMIC_CATEGORIES: ReasonCategory[] = [
  "academic",
  "college",
  "library",
  "lab",
  "exam",
];

export type ManualVerificationPolicy = "allow_with_reason" | "gps_only";

export type GeofenceReason =
  | "eligible"
  | "not_configured"
  | "location_missing"
  | "outside_geofence"
  | "low_accuracy"
  | "stale_location"
  | "invalid_location";

/** Raw location fix captured once (explicit student action) for return confirmation. */
export interface LocationEvidenceInput {
  latitude: number;
  longitude: number;
  accuracyM: number;
  capturedAt: string;
}

/** Location + eligibility evidence stored with the return confirmation. */
export interface LocationEvidence extends LocationEvidenceInput {
  distanceM: number | null;
  radiusM: number | null;
  eligible: boolean;
  reason: GeofenceReason;
  submittedAt: string;
  attempt: number;
}

export type ReturnVerificationMethod = "geofence" | "manual_override" | "legacy";

export interface ReturnEvidence {
  location?: LocationEvidence | null;
  method: ReturnVerificationMethod;
  verifiedAt?: string;
  verifiedBy?: string;
  verificationNote?: string | null;
}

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
  /** Minutes an unacknowledged emergency waits before escalation to the owner. */
  emergencyEscalationMinutes: number;
  /** Minutes before expected return when the student gets a reminder. */
  returnReminderLeadMinutes: number;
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
  /** Small self-uploaded profile photo as a base64 PNG/JPEG/WebP data URL. */
  avatarUrl?: string | null;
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
  /** Geofence centre (WGS84). Optional for legacy / unconfigured hostels. */
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadiusM?: number;
  accuracyThresholdM?: number;
  freshnessThresholdS?: number;
  manualVerificationPolicy?: ManualVerificationPolicy;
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

/** Optional floor/block responsibility within a hostel (labels match floor/building names). */
export interface WardenResponsibility {
  hostelId: string;
  floors: string[];
}

export interface Warden {
  id: string;
  profileId: string;
  employeeId: string;
  status: EntityStatus;
  hostelIds: string[];
  trainingCompleted: boolean;
  createdAt: string;
  responsibilities?: WardenResponsibility[];
}

/** Audited overlay; never replaces original history. All keys optional. */
export interface CorrectionPatch {
  destination?: string;
  reasonText?: string;
  expectedReturnAt?: string;
  notes?: string;
}

/** One student in an exit request group (the lead is always included). */
export interface RequestParticipant {
  studentId: string;
  fullName: string;
  rollNo: string;
  roomNumber: string;
  isLead: boolean;
}

export interface ExitRequest {
  id: string;
  studentId: string;
  hostelId: string;
  destination: string;
  reasonCategory: ReasonCategory;
  academicSubcategory?: AcademicSubcategory | null;
  reasonText: string;
  expectedReturnAt: string;
  notes: string;
  hasPhotoEvidence: boolean;
  isEmergency: boolean;
  /** Evidence from the student's return confirmation + warden verification. */
  returnEvidence?: ReturnEvidence | null;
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
  /** Group participants (lead first). Absent on legacy records = lead only. */
  participants?: RequestParticipant[];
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
  actorRole: "warden" | "student" | "super_admin" | "monitor" | "system";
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
  | "return_reminder"
  | "emergency"
  | "emergency_acknowledged"
  | "emergency_resolved"
  | "emergency_escalated"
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

export type EmergencyType = "medical" | "family" | "safety" | "contact_warden";
export const EMERGENCY_TYPES: EmergencyType[] = ["medical", "family", "safety", "contact_warden"];
export type EmergencyStatus = "open" | "acknowledged" | "resolved";

/**
 * Emergency event raised from the student app. Independent of the normal exit
 * approval workflow: it is never blocked by an active/pending request and
 * does not automatically contact any external emergency service.
 */
export interface EmergencyEvent {
  id: string;
  studentId: string;
  hostelId: string;
  type: EmergencyType;
  note: string;
  status: EmergencyStatus;
  createdAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolutionNote: string | null;
  escalatedAt: string | null;
  source: "student-app";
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

/** Hostel support staff managed by the owner / assistant monitor. */
export type StaffRole =
  | "assistant_warden"
  | "caretaker"
  | "cook"
  | "security"
  | "housekeeping"
  | "maintenance"
  | "office";

export const STAFF_ROLES: StaffRole[] = [
  "assistant_warden",
  "caretaker",
  "cook",
  "security",
  "housekeeping",
  "maintenance",
  "office",
];

export interface StaffMember {
  id: string;
  hostelId: string;
  fullName: string;
  role: StaffRole;
  employeeId: string;
  phone: string;
  status: EntityStatus;
  createdAt: string;
}

/** Unified campus services module: canteen pre-order / counter queue. */
export type CanteenCategory = "breakfast" | "meals" | "snacks" | "beverages";

export const CANTEEN_CATEGORIES: CanteenCategory[] = ["breakfast", "meals", "snacks", "beverages"];

export interface CanteenMenuItem {
  id: string;
  name: string;
  category: CanteenCategory;
  /** Integer rupees. */
  price: number;
  vegetarian: boolean;
  available: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CanteenOrderStatus = "placed" | "preparing" | "ready" | "completed" | "cancelled";

export interface CanteenOrderLine {
  menuItemId: string;
  name: string;
  /** Unit price captured at order time (integer rupees). */
  price: number;
  quantity: number;
}

export interface CanteenOrder {
  id: string;
  /** Human reference: CQ-1234. */
  code: string;
  orderedBy: string;
  hostelId: string | null;
  lines: CanteenOrderLine[];
  total: number;
  status: CanteenOrderStatus;
  note: string;
  createdAt: string;
  updatedAt: string;
  statusUpdatedBy: string | null;
}

/** Print / Xerox module: queue job paid at the counter (integer rupees). */
export type PrintColorMode = "bw" | "color";
export type PrintSides = "single" | "double";
export type PrintJobStatus = "submitted" | "printing" | "ready" | "collected" | "cancelled";

export const PRINT_PRICE_BW_PER_PAGE = 2;
export const PRINT_PRICE_COLOR_PER_PAGE = 10;

export interface PrintJob {
  id: string;
  /** Human reference: PR-1234. */
  code: string;
  submittedBy: string;
  hostelId: string | null;
  fileName: string;
  pages: number;
  copies: number;
  colorMode: PrintColorMode;
  sides: PrintSides;
  notes: string;
  unitPrice: number;
  total: number;
  status: PrintJobStatus;
  createdAt: string;
  updatedAt: string;
  statusUpdatedBy: string | null;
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
  emergencyEvents: EmergencyEvent[];
  events: MovementEvent[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  corrections: CorrectionRequest[];
  announcements: Announcement[];
  complaints: Complaint[];
  maintenance: MaintenanceRequest[];
  visitors: VisitorRecord[];
  staff: StaffMember[];
  canteenMenu: CanteenMenuItem[];
  canteenOrders: CanteenOrder[];
  printJobs: PrintJob[];
  auditSeq: number;
}

export interface ClientSession {
  profileId: string;
  signedInAt: string;
}
