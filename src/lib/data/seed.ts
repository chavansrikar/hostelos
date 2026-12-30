import type {
  AppNotification,
  Announcement,
  AuditLog,
  Building,
  Campus,
  CanteenMenuItem,
  CanteenOrder,
  Complaint,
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
  MaintenanceRequest,
  MovementEvent,
  MovementEventType,
  PrintJob,
  Profile,
  ReasonCategory,
  Room,
  Settings,
  StaffMember,
  Student,
  UserPreferences,
  VisitorRecord,
  Warden,
} from "@/lib/domain/types";

/**
 * Deterministic DEMO seed. All identities, phone numbers, institutions and
 * records are fictional. Timestamps are relative to `now` so dashboards always
 * show live-looking activity; the data is NEVER presented as real.
 * Bump DEMO_DB_VERSION whenever the shape changes (resets stale localStorage).
 */
export const DEMO_DB_VERSION = 4;

type Rng = () => number;

function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: Rng, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

function weightedPick<T extends string>(rng: Rng, entries: readonly [T, number][]): T {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let roll = rng() * total;
  for (const [value, w] of entries) {
    roll -= w;
    if (roll <= 0) return value;
  }
  return entries[entries.length - 1][0];
}

const FIRST_M = [
  "Aarav", "Vihaan", "Aditya", "Vivaan", "Arjun", "Sai", "Karthik", "Nikhil", "Rohan", "Varun",
  "Harsha", "Manoj", "Pranav", "Rahul", "Sandeep", "Teja", "Vamsi", "Yashwanth", "Abhishek", "Deepak",
  "Ganesh", "Harish", "Kiran", "Mohan", "Naveen", "Pavan", "Rakesh", "Suresh", "Tarun", "Vikram",
  "Ajay", "Bharat", "Chetan", "Dinesh", "Eshwar", "Farhan", "Gautham", "Hemant", "Imran", "Jagan",
  "Krishna", "Lokesh", "Mahesh", "Nithin", "Omkar", "Pradeep", "Ravi", "Shyam", "Uday", "Vinay",
] as const;

const FIRST_F = [
  "Ananya", "Aadya", "Bhavana", "Chandana", "Deepika", "Divya", "Harika", "Ishita", "Jyothi", "Kavya",
  "Keerthi", "Lahari", "Meghana", "Nandini", "Pooja", "Priya", "Ramya", "Sahithi", "Sneha", "Sowmya",
  "Sravani", "Swathi", "Tanvi", "Tejaswi", "Vaishnavi", "Varshini", "Yamini", "Zoya", "Anjali", "Bhoomika",
  "Charitha", "Harshini", "Manasa", "Navyasri", "Rishitha", "Sanjana",
] as const;

const LAST_NAMES = [
  "Reddy", "Sharma", "Rao", "Naidu", "Kumar", "Varma", "Prasad", "Chowdary", "Gupta", "Iyer",
  "Nair", "Menon", "Patel", "Joshi", "Kulkarni", "Desai", "Bhat", "Shetty", "Raju", "Yadav",
  "Mishra", "Pandey", "Saxena", "Agarwal", "Bose", "Ghosh", "Das", "Pillai", "Krishnan", "Murthy",
] as const;

const DEPARTMENTS: Department[] = [
  { id: "dept-cse", institutionId: "inst-1", code: "CSE", name: "Computer Science & Engineering" },
  { id: "dept-ece", institutionId: "inst-1", code: "ECE", name: "Electronics & Communication Engineering" },
  { id: "dept-eee", institutionId: "inst-1", code: "EEE", name: "Electrical & Electronics Engineering" },
  { id: "dept-mech", institutionId: "inst-1", code: "MECH", name: "Mechanical Engineering" },
  { id: "dept-civil", institutionId: "inst-1", code: "CIVIL", name: "Civil Engineering" },
  { id: "dept-mba", institutionId: "inst-1", code: "MBA", name: "Business Administration" },
];

const DEPT_WEIGHTS: readonly [string, number][] = [
  ["dept-cse", 30],
  ["dept-ece", 20],
  ["dept-eee", 15],
  ["dept-mech", 14],
  ["dept-civil", 11],
  ["dept-mba", 10],
];

const DESTINATIONS: Record<ReasonCategory, string[]> = {
  medical: [
    "City Care Hospital, Uppal",
    "Gandhi Hospital, Secunderabad",
    "Apollo Clinic, Habsiguda",
    "Sri Venkateswara Dental Clinic",
  ],
  personal: ["Home — Hyderabad", "Bank branch, Uppal", "Passport Seva Kendra, Secunderabad", "Home — Secunderabad"],
  family: ["Home — Warangal", "Home — Nalgonda", "Home — Hyderabad", "Sister's college, Hyderabad"],
  shopping: ["Uppal Market", "City Centre Mall", "Lifestyle Store, Habsiguda", "Book stall, Ghatkesar Bazaar"],
  academic: ["State Central Library, Afzalgunj", "College exam cell, Admin Block", "Research lab, Block C", "Project guide's office, ACE Campus"],
  official: ["Collectorate, Medchal", "Internship office, Hyderabad", "Scholarship verification office", "ACE Placement Cell, Admin Block"],
  college: ["College main block, exam cell", "Department office, Block C", "Placement cell, Admin Block"],
  library: ["State Central Library, Afzalgunj", "College central library", "Department reading room"],
  lab: ["Research lab, Block C", "Central instrumentation lab", "Project lab, Block D"],
  exam: ["Exam cell, Admin Block", "Examination centre, ACE Campus", "Viva voce centre, Block A"],
  other: ["Secunderabad Railway Station (receive cousin)", "Friend's house, LB Nagar", "Post office, Ghatkesar", "Temple, Yadadri"],
};

const REASON_TEXT: Record<ReasonCategory, string[]> = {
  medical: [
    "Fever and cold; doctor appointment at 6 pm.",
    "Dental check-up; appointment slip with the clinic.",
    "Persistent headache; need a specialist consultation.",
  ],
  personal: ["Need to visit the bank branch for KYC update.", "Collect my renewed passport from the centre.", "Attend a family friend's engagement."],
  family: ["Father met with a minor accident; need to go home immediately.", "Family function at home this evening.", "Mother is unwell; going home for the night."],
  shopping: ["Need to buy textbooks and stationery for semester exams.", "Buy a new pair of shoes for the lab test.", "Festival shopping with family."],
  academic: ["Reference books at the state library for the mini project.", "Submit the scholarship form at the exam cell.", "Meet the project guide at the city lab."],
  official: ["Scholarship verification at the district office.", "Aadhaar update at the service centre.", "Internship onboarding formalities at the company office."],
  college: ["Collect my hall ticket from the exam cell.", "Meet the department coordinator about attendance.", "Submit forms at the college office."],
  library: ["Return reference books and renew library membership.", "Study at the central library for exams.", "Collect a reserved book from the state library."],
  lab: ["Complete the lab project demo with the guide.", "Collect lab equipment from the department store.", "Attend an extra lab session in Block C."],
  exam: ["Viva voce for the mini project.", "Practical exam at the examination centre.", "Collect the revaluation result from the exam cell."],
  other: ["Receive my cousin at the railway station.", "Deliver documents to my uncle's office.", "Visit the post office for a parcel."],
};

const REASON_WEIGHTS: readonly [ReasonCategory, number][] = [
  ["personal", 22],
  ["medical", 18],
  ["family", 15],
  ["shopping", 10],
  ["academic", 12],
  ["official", 8],
  ["college", 4],
  ["library", 3],
  ["lab", 3],
  ["exam", 3],
  ["other", 6],
];

const ACADEMIC_SUBS: readonly import("@/lib/domain/types").AcademicSubcategory[] = [
  "classes",
  "project",
  "internship",
  "workshop",
  "exam",
  "faculty",
  "library_research",
];

const DEPT_CODE: Record<string, string> = Object.fromEntries(DEPARTMENTS.map((d) => [d.id, d.code]));

function isoMinus(now: Date, minutes: number): string {
  return new Date(now.getTime() - minutes * 60000).toISOString();
}

function isoPlus(now: Date, minutes: number): string {
  return new Date(now.getTime() + minutes * 60000).toISOString();
}

export function defaultPreferences(language: UserPreferences["language"] = "en"): UserPreferences {
  return {
    language,
    wardenMode: "easy",
    largeText: false,
    highContrast: false,
    reducedMotion: false,
    voiceGuidance: true,
    audioFeedback: false,
    tutorialsSeen: [],
  };
}

export function generateDemoDb(nowInput: Date = new Date()): DemoDb {
  const now = new Date(nowInput);
  const rng = mulberry32(0x5eed2026);

  const institution: Institution = {
    id: "inst-1",
    name: "ACE Engineering College",
    shortName: "ACE",
    timezone: "Asia/Kolkata",
    academicYear: "2026–27",
    address: "Ankushapur, Ghatkesar, Medchal–Malkajgiri, Telangana 501301",
  };

  const campuses: Campus[] = [
    { id: "campus-main", institutionId: "inst-1", name: "ACE Engineering College — Main Campus", address: "Ankushapur, Ghatkesar, Medchal–Malkajgiri, Telangana 501301" },
  ];

  const holidays: Holiday[] = [
    { id: "hol-1", name: "Sankranti Holidays begin", date: "2027-01-12" },
    { id: "hol-2", name: "Republic Day", date: "2027-01-26" },
    { id: "hol-3", name: "College Foundation Day", date: "2027-02-10" },
  ];

  const settings: Settings = {
    graceMinutes: 15,
    maxActiveRequests: 1,
    emergencyRequiresApproval: true,
    retentionDays: 1095,
    approvalSlaMinutes: 60,
    emergencyEscalationMinutes: 10,
    returnReminderLeadMinutes: 30,
    notificationRules: {
      overdueAlerts: true,
      pendingAlerts: true,
      emergencyAlerts: true,
      dailyDigest: true,
    },
  };

  // ───────────────────────── Hostels, buildings, floors, rooms ─────────────────────────
  const hostelLayouts: {
    id: string;
    name: string;
    code: string;
    type: Hostel["type"];
    address: string;
    latitude: number;
    longitude: number;
    buildings: string[];
    levels: number[];
    roomsPerFloor: number;
    roomCapacity: number;
    studentCount: number;
  }[] = [
    // Fictional campus gates near Hyderabad, Telangana (demo coordinates only).
    { id: "h-kaveri", name: "Kaveri Boys Hostel", code: "KVR", type: "boys", address: "ACE Main Campus, North Block A & B", latitude: 16.3067, longitude: 80.4365, buildings: ["A", "B"], levels: [0, 1, 2, 3], roomsPerFloor: 5, roomCapacity: 3, studentCount: 52 },
    { id: "h-godavari", name: "Godavari Boys Hostel", code: "GDR", type: "boys", address: "ACE Main Campus, East Block A & B", latitude: 16.3092, longitude: 80.44, buildings: ["A", "B"], levels: [0, 1, 2], roomsPerFloor: 4, roomCapacity: 3, studentCount: 30 },
    { id: "h-krishna", name: "Krishna Girls Hostel", code: "KRS", type: "girls", address: "ACE Main Campus, South Block A & B", latitude: 16.3035, longitude: 80.432, buildings: ["A", "B"], levels: [0, 1, 2], roomsPerFloor: 5, roomCapacity: 3, studentCount: 36 },
    { id: "h-narmada", name: "Narmada PG Hostel", code: "NRM", type: "pg", address: "ACE Main Campus, West Block A", latitude: 16.312, longitude: 80.445, buildings: ["A"], levels: [0, 1], roomsPerFloor: 6, roomCapacity: 3, studentCount: 12 },
  ];
  const GEO_DEFAULTS = {
    geofenceRadiusM: 250,
    accuracyThresholdM: 150,
    freshnessThresholdS: 300,
    manualVerificationPolicy: "allow_with_reason" as const,
  };

  const hostels: Hostel[] = [];
  const buildings: Building[] = [];
  const floors: Floor[] = [];
  const rooms: Room[] = [];

  for (const layout of hostelLayouts) {
    const capacity = layout.buildings.length * layout.levels.length * layout.roomsPerFloor * layout.roomCapacity;
    hostels.push({
      id: layout.id,
      campusId: "campus-main",
      name: layout.name,
      code: layout.code,
      type: layout.type,
      capacity,
      address: layout.address,
      status: "active",
      createdAt: isoMinus(now, 60 * 24 * 400),
      latitude: layout.latitude,
      longitude: layout.longitude,
      ...GEO_DEFAULTS,
    });
    for (const b of layout.buildings) {
      const buildingId = `bld-${layout.code.toLowerCase()}-${b.toLowerCase()}`;
      buildings.push({ id: buildingId, hostelId: layout.id, name: b });
      for (const level of layout.levels) {
        const floorId = `flr-${layout.code.toLowerCase()}-${b.toLowerCase()}-${level}`;
        floors.push({
          id: floorId,
          hostelId: layout.id,
          buildingId,
          name: level === 0 ? "Ground Floor" : `Floor ${level}`,
          level,
        });
        for (let r = 1; r <= layout.roomsPerFloor; r++) {
          rooms.push({
            id: `room-${layout.code.toLowerCase()}-${b.toLowerCase()}-${level}${String(r).padStart(2, "0")}`,
            hostelId: layout.id,
            buildingId,
            floorId,
            number: `${b}-${level}${String(r).padStart(2, "0")}`,
            capacity: layout.roomCapacity,
            roomType: layout.roomCapacity > 2 ? "Triple sharing" : "Double sharing",
          });
        }
      }
    }
  }

  // ───────────────────────── Profiles, wardens, students ─────────────────────────
  const createdAtBase = isoMinus(now, 60 * 24 * 120);
  const profiles: Profile[] = [];
  const preferences: Record<string, UserPreferences> = {};
  const wardens: Warden[] = [];
  const students: Student[] = [];

  function addProfile(p: Omit<Profile, "status" | "createdAt"> & Partial<Pick<Profile, "status" | "createdAt">>) {
    const profile: Profile = { status: "active", createdAt: createdAtBase, avatarUrl: null, ...p };
    profiles.push(profile);
    preferences[profile.id] = defaultPreferences("en");
    return profile;
  }

  // Owner
  addProfile({
    id: "p-owner",
    role: "super_admin",
    fullName: "Dr. Rajeshwari Prasad",
    email: "owner@hostelos.demo",
    phone: "+91 00000 10001",
  });

  // Monitor (semi-admin): read-only oversight across hostels, movements and audit.
  addProfile({
    id: "p-monitor",
    role: "monitor",
    fullName: "Vikram Desai",
    email: "monitor@hostelos.demo",
    phone: "+91 00000 10002",
    createdAt: isoMinus(now, 60 * 24 * 110),
  });

  // Wardens
  const wardenDefs: {
    id: string;
    profileId: string;
    name: string;
    email: string;
    employeeId: string;
    hostelIds: string[];
    status: "active" | "inactive";
    training: boolean;
    prefs: Partial<UserPreferences>;
  }[] = [
    { id: "w-1", profileId: "p-warden-1", name: "Lakshmi Devi", email: "warden@hostelos.demo", employeeId: "W-1001", hostelIds: ["h-kaveri"], status: "active", training: true, prefs: { language: "te", voiceGuidance: true, audioFeedback: true } },
    { id: "w-2", profileId: "p-warden-2", name: "Srinivas Rao", email: "warden2@hostelos.demo", employeeId: "W-1002", hostelIds: ["h-godavari"], status: "active", training: true, prefs: { language: "hi", voiceGuidance: true, tutorialsSeen: ["going-out"] } },
    { id: "w-3", profileId: "p-warden-3", name: "Padma Kumari", email: "warden3@hostelos.demo", employeeId: "W-1003", hostelIds: ["h-krishna"], status: "active", training: true, prefs: { language: "en", tutorialsSeen: ["going-out"] } },
    { id: "w-4", profileId: "p-warden-4", name: "Anitha Reddy", email: "warden4@hostelos.demo", employeeId: "W-1004", hostelIds: ["h-narmada"], status: "active", training: false, prefs: { language: "en", tutorialsSeen: ["going-out"] } },
    { id: "w-5", profileId: "p-warden-5", name: "Ramesh Babu", email: "warden5@hostelos.demo", employeeId: "W-1005", hostelIds: ["h-godavari"], status: "inactive", training: false, prefs: { language: "en" } },
  ];
  for (const wd of wardenDefs) {
    addProfile({
      id: wd.profileId,
      role: "warden",
      fullName: wd.name,
      email: wd.email,
      phone: `+91 00000 2000${wd.id.slice(-1)}`,
      status: wd.status,
      createdAt: isoMinus(now, 60 * 24 * 200),
    });
    wardens.push({
      id: wd.id,
      profileId: wd.profileId,
      employeeId: wd.employeeId,
      status: wd.status,
      hostelIds: wd.hostelIds,
      trainingCompleted: wd.training,
      createdAt: isoMinus(now, 60 * 24 * 200),
    });
    preferences[wd.profileId] = { ...defaultPreferences(), ...wd.prefs };
  }

  const usedNames = new Set<string>();
  function makeName(gender: "M" | "F", force?: { first: string; last: string }): string {
    if (force) {
      usedNames.add(`${force.first} ${force.last}`);
      return `${force.first} ${force.last}`;
    }
    for (let attempt = 0; attempt < 300; attempt++) {
      const first = pick(rng, gender === "M" ? FIRST_M : FIRST_F);
      const last = pick(rng, LAST_NAMES);
      const full = `${first} ${last}`;
      if (!usedNames.has(full)) {
        usedNames.add(full);
        return full;
      }
    }
    return `${pick(rng, gender === "M" ? FIRST_M : FIRST_F)} ${pick(rng, LAST_NAMES)} ${usedNames.size}`;
  }

  const roomOccupancy = new Map<string, number>();

  function addStudent(args: {
    id: string;
    profileId: string;
    name: string;
    email: string;
    rollNo: string;
    departmentId: string;
    year: number;
    hostelId: string;
    roomId: string | null;
    guardian?: Guardian | null;
    prefs?: Partial<UserPreferences>;
  }): Student {
    addProfile({
      id: args.profileId,
      role: "student",
      fullName: args.name,
      email: args.email,
      phone: `+91 00000 3${args.id.slice(-4).padStart(4, "0")}`,
      createdAt: isoMinus(now, 60 * 24 * 150),
    });
    if (args.prefs) preferences[args.profileId] = { ...defaultPreferences(), ...args.prefs };
    if (args.roomId) roomOccupancy.set(args.roomId, (roomOccupancy.get(args.roomId) ?? 0) + 1);
    const student: Student = {
      id: args.id,
      profileId: args.profileId,
      rollNo: args.rollNo,
      departmentId: args.departmentId,
      year: args.year,
      hostelId: args.hostelId,
      roomId: args.roomId,
      status: "active",
      joinedAt: isoMinus(now, 60 * 24 * 140),
      guardian: args.guardian ?? null,
    };
    students.push(student);
    return student;
  }

  function makeGuardian(lastName: string, index: number): Guardian {
    const father = pick(rng, FIRST_M);
    const isMother = rng() < 0.35;
    return {
      name: isMother ? `${pick(rng, FIRST_F)} ${lastName}` : `${father} ${lastName}`,
      relation: isMother ? "Mother" : "Father",
      phone: `+91 00000 4${String(1000 + index).slice(-4)}`,
      consentToNotify: rng() < 0.7,
    };
  }

  function findRoom(hostelId: string, number: string): Room {
    const room = rooms.find((r) => r.hostelId === hostelId && r.number === number);
    if (!room) throw new Error(`Seed room not found: ${hostelId} ${number}`);
    return room;
  }

  // Special demo students with fixed identities (fictional).
  const arjunRoom = findRoom("h-kaveri", "A-204");
  addStudent({
    id: "stu-001",
    profileId: "p-stu-001",
    name: "Arjun Reddy",
    email: "student@hostelos.demo",
    rollNo: "24CS042",
    departmentId: "dept-cse",
    year: 3,
    hostelId: "h-kaveri",
    roomId: arjunRoom.id,
    guardian: { name: "Srinivas Reddy", relation: "Father", phone: "+91 00000 40001", consentToNotify: true },
  });
  const rohitRoom = findRoom("h-godavari", "A-103");
  addStudent({
    id: "stu-002",
    profileId: "p-stu-002",
    name: "Rohit Sharma",
    email: "student2@hostelos.demo",
    rollNo: "25EC107",
    departmentId: "dept-ece",
    year: 2,
    hostelId: "h-godavari",
    roomId: rohitRoom.id,
    guardian: { name: "Mohan Sharma", relation: "Father", phone: "+91 00000 40002", consentToNotify: false },
  });
  const ananyaRoom = findRoom("h-krishna", "A-205");
  addStudent({
    id: "stu-003",
    profileId: "p-stu-003",
    name: "Ananya Sharma",
    email: "student3@hostelos.demo",
    rollNo: "24EE190",
    departmentId: "dept-eee",
    year: 3,
    hostelId: "h-krishna",
    roomId: ananyaRoom.id,
    guardian: { name: "Lakshmi Sharma", relation: "Mother", phone: "+91 00000 40003", consentToNotify: true },
  });

  // Remaining students per hostel, assigned to rooms with free capacity.
  let studentSeq = 3;
  let roomCursor = 0;
  for (const layout of hostelLayouts) {
    const existing = students.filter((s) => s.hostelId === layout.id).length;
    const toCreate = layout.studentCount - existing;
    const hostelRooms = rooms.filter((r) => r.hostelId === layout.id);
    const gender: "M" | "F" = layout.type === "girls" ? "F" : "M";
    for (let k = 0; k < toCreate; k++) {
      studentSeq += 1;
      const id = `stu-${String(studentSeq).padStart(3, "0")}`;
      const fullName = makeName(gender);
      const [first, ...rest] = fullName.split(" ");
      const lastName = rest.join(" ") || "Rao";
      // Find next room with free capacity (wraps around).
      let room: Room | undefined;
      for (let attempt = 0; attempt < hostelRooms.length; attempt++) {
        const candidate = hostelRooms[(roomCursor + attempt) % hostelRooms.length];
        if ((roomOccupancy.get(candidate.id) ?? 0) < candidate.capacity) {
          room = candidate;
          roomCursor = (roomCursor + attempt) % hostelRooms.length;
          break;
        }
      }
      const deptId = weightedPick(rng, DEPT_WEIGHTS);
      const year = weightedPick(rng, [["1", 27], ["2", 28], ["3", 25], ["4", 20]] as const) as unknown as number;
      const yearNum = Number(year);
      const joinYY = String(26 - (yearNum - 1)).padStart(2, "0");
      const rollNo = `${joinYY}${DEPT_CODE[deptId]}${String(100 + studentSeq).padStart(3, "0")}`;
      const email = `${first.toLowerCase()}.${lastName.toLowerCase().replace(/\s+/g, "")}${studentSeq}@student.hostelos.demo`;
      addStudent({
        id,
        profileId: `p-${id}`,
        name: fullName,
        email,
        rollNo,
        departmentId: deptId,
        year: yearNum,
        hostelId: layout.id,
        roomId: room?.id ?? null,
        guardian: rng() < 0.32 ? makeGuardian(lastName, studentSeq) : null,
      });
    }
  }

  // Fixed group-demo companion in Kaveri (no active request) so two demo
  // logins can exercise group exit requests end-to-end.
  const kiranRoom = findRoom("h-kaveri", "A-205");
  addStudent({
    id: "stu-131",
    profileId: "p-stu-131",
    name: "Kiran Kumar",
    email: "student4@hostelos.demo",
    rollNo: "24ME118",
    departmentId: "dept-mech",
    year: 3,
    hostelId: "h-kaveri",
    roomId: kiranRoom.id,
    guardian: { name: "Ramesh Kumar", relation: "Father", phone: "+91 00000 40004", consentToNotify: true },
  });

  // Keep STUN-free/fictional phones deterministic (already prefixed +91 00000).

  // ───────────────────────── Request/event/audit/notification helpers ─────────────────────────
  const requests: ExitRequest[] = [];
  const emergencyEvents: EmergencyEvent[] = [];
  let emergencySeq = 0;
  const events: MovementEvent[] = [];
  const notifications: AppNotification[] = [];
  const auditLogs: AuditLog[] = [];
  const corrections: CorrectionRequest[] = [];
  let requestSeq = 0;
  let eventSeq = 0;
  let notifSeq = 0;
  let auditSeq = 0;

  const studentById = new Map(students.map((s) => [s.id, s]));
  const profileById = new Map(profiles.map((p) => [p.id, p]));

  function studentName(studentId: string): string {
    const s = studentById.get(studentId);
    return s ? profileById.get(s.profileId)?.fullName ?? "Student" : "Student";
  }

  function wardenForHostel(hostelId: string): Warden {
    const w = wardens.find((x) => x.status === "active" && x.hostelIds.includes(hostelId));
    if (!w) throw new Error(`No active warden for ${hostelId}`);
    return w;
  }

  function addAudit(
    actorProfileId: string | null,
    action: string,
    entityType: string,
    entityId: string,
    summary: string,
    createdAt: string,
    metadata: Record<string, unknown> = {},
  ): void {
    auditSeq += 1;
    const actor = actorProfileId ? profileById.get(actorProfileId) : undefined;
    auditLogs.push({
      id: `aud-${String(auditSeq).padStart(5, "0")}`,
      actorProfileId,
      actorRole: actor?.role ?? "system",
      actorName: actor?.fullName ?? "System",
      action,
      entityType,
      entityId,
      summary,
      metadata,
      createdAt,
    });
  }

  function addEvent(
    req: ExitRequest,
    type: MovementEventType,
    occurredAt: string,
    actorProfileId: string | null,
    note: string | null = null,
    metadata: Record<string, unknown> = {},
  ): void {
    eventSeq += 1;
    const actor = actorProfileId ? profileById.get(actorProfileId) : undefined;
    events.push({
      id: `evt-${String(eventSeq).padStart(5, "0")}`,
      requestId: req.id,
      studentId: req.studentId,
      hostelId: req.hostelId,
      type,
      actorProfileId,
      actorRole: actor?.role ?? "system",
      actorName: actor?.fullName ?? "System",
      occurredAt,
      note,
      metadata,
    });
  }

  function notify(
    recipientProfileId: string,
    type: AppNotification["type"],
    title: string,
    body: string,
    createdAt: string,
    opts: { link?: string | null; hostelId?: string | null; requestId?: string | null; readAt?: string | null } = {},
  ): void {
    notifSeq += 1;
    notifications.push({
      id: `ntf-${String(notifSeq).padStart(5, "0")}`,
      recipientProfileId,
      type,
      title,
      body,
      link: opts.link ?? null,
      hostelId: opts.hostelId ?? null,
      requestId: opts.requestId ?? null,
      readAt: opts.readAt ?? null,
      createdAt,
    });
  }

  interface SeedRequestSpec {
    studentId: string;
    destination?: string;
    category: ReasonCategory;
    reasonText?: string;
    notes?: string;
    submittedMinAgo: number;
    expectedInMin: number; // relative to now; negative = overdue
    isEmergency?: boolean;
    hasPhoto?: boolean;
    decision?: "approve" | "reject" | "clarify" | "cancel" | "none";
    decisionMinAgo?: number;
    decisionNote?: string | null;
    exitMinAgo?: number;
    overdueFlagMinAgo?: number;
    returnConfirmMinAgo?: number;
    returnMinAgo?: number;
    correctedFields?: ExitRequest["correctedFields"];
  }

  function seedRequest(spec: SeedRequestSpec): ExitRequest {
    requestSeq += 1;
    const student = studentById.get(spec.studentId);
    if (!student) throw new Error(`Seed student missing: ${spec.studentId}`);
    const warden = wardenForHostel(student.hostelId);
    const id = `req-${String(requestSeq).padStart(4, "0")}`;
    const submittedAt = isoMinus(now, spec.submittedMinAgo);
    const destination = spec.destination ?? pick(rng, DESTINATIONS[spec.category]);
    const reasonText = spec.reasonText ?? pick(rng, REASON_TEXT[spec.category]);
    const category = spec.category;
    const academicSubcategory =
      category === "academic" || category === "college" || category === "library" || category === "lab" || category === "exam"
        ? ACADEMIC_SUBS[Math.floor(rng() * ACADEMIC_SUBS.length)]
        : null;
    const leadProfile = profileById.get(student.profileId);
    const leadRoom = student.roomId ? rooms.find((r) => r.id === student.roomId) : undefined;
    const req: ExitRequest = {
      id,
      studentId: student.id,
      hostelId: student.hostelId,
      destination,
      reasonCategory: category,
      academicSubcategory,
      reasonText,
      expectedReturnAt: isoPlus(now, spec.expectedInMin),
      notes: spec.notes ?? "",
      hasPhotoEvidence: spec.hasPhoto ?? false,
      isEmergency: spec.isEmergency ?? false,
      returnEvidence: null,
      state: "PENDING",
      version: 1,
      createdAt: isoMinus(now, spec.submittedMinAgo + 3),
      updatedAt: submittedAt,
      submittedAt,
      decidedAt: null,
      decidedBy: null,
      decisionNote: null,
      exitedAt: null,
      exitedVerifiedBy: null,
      returnConfirmedAt: null,
      returnedAt: null,
      returnVerifiedBy: null,
      overdueFlaggedAt: null,
      cancelledAt: null,
      cancelReason: null,
      clarificationNote: null,
      clarificationRequestedAt: null,
      correctedFields: spec.correctedFields ?? {},
      participants: [
        {
          studentId: student.id,
          fullName: leadProfile?.fullName ?? "Student",
          rollNo: student.rollNo,
          roomNumber: leadRoom?.number ?? "",
          isLead: true,
        },
      ],
    };
    requests.push(req);

    const bump = (at: string) => {
      req.version += 1;
      req.updatedAt = at;
    };

    addAudit(student.profileId, "request.submit", "exit_request", id, `${studentName(student.id)} submitted an exit request to ${destination}`, submittedAt, {
      category: spec.category,
      hostelId: student.hostelId,
      emergency: req.isEmergency,
    });
    notify(
      warden.profileId,
      "request_submitted",
      `New exit request: ${studentName(student.id)}`,
      `${spec.category} · ${destination} · expected back soon`,
      submittedAt,
      { link: "/warden/going-out", hostelId: student.hostelId, requestId: id },
    );

    const decisionAt = spec.decisionMinAgo !== undefined ? isoMinus(now, spec.decisionMinAgo) : null;

    if (spec.decision === "clarify" && decisionAt) {
      req.state = "NEEDS_CLARIFICATION";
      req.decidedAt = decisionAt;
      req.decidedBy = warden.profileId;
      req.decidedBy = warden.profileId;
      req.decidedAt = decisionAt;
      req.clarificationRequestedAt = decisionAt;
      req.clarificationNote = spec.decisionNote ?? "Please add more details about where you are going.";
      bump(decisionAt);
      addAudit(warden.profileId, "request.clarify", "exit_request", id, `${warden.profileId ? profileById.get(warden.profileId)?.fullName : "Warden"} asked ${studentName(student.id)} for more details`, decisionAt, { hostelId: student.hostelId });
      notify(student.profileId, "request_clarification", "Warden asked a question", req.clarificationNote ?? "", decisionAt, { link: `/student/requests/${id}`, hostelId: student.hostelId, requestId: id });
    } else if (spec.decision === "approve" || spec.decision === "reject") {
      req.state = spec.decision === "approve" ? "APPROVED" : "REJECTED";
      req.decidedAt = decisionAt ?? submittedAt;
      req.decidedBy = warden.profileId;
      req.decisionNote = spec.decisionNote ?? (spec.decision === "approve" ? "Approved. Please be back by the expected time." : "Please contact the warden office.");
      bump(req.decidedAt);
      addAudit(warden.profileId, `request.${spec.decision}`, "exit_request", id, `${profileById.get(warden.profileId)?.fullName} ${spec.decision === "approve" ? "approved" : "rejected"} ${studentName(student.id)}'s request`, req.decidedAt, { hostelId: student.hostelId });
      notify(
        student.profileId,
        spec.decision === "approve" ? "request_approved" : "request_rejected",
        spec.decision === "approve" ? "Exit request approved" : "Exit request rejected",
        `${destination} · ${req.decisionNote}`,
        req.decidedAt,
        { link: `/student/requests/${id}`, hostelId: student.hostelId, requestId: id, readAt: spec.exitMinAgo !== undefined ? isoMinus(now, spec.exitMinAgo) : null },
      );
    } else if (spec.decision === "cancel" && decisionAt) {
      req.state = "CANCELLED";
      req.cancelledAt = decisionAt;
      req.cancelReason = spec.decisionNote ?? "Plan changed.";
      bump(decisionAt);
      addAudit(student.profileId, "request.cancel", "exit_request", id, `${studentName(student.id)} cancelled an exit request`, decisionAt, { hostelId: student.hostelId });
    }

    if (spec.exitMinAgo !== undefined && req.state === "APPROVED") {
      const exitedAt = isoMinus(now, spec.exitMinAgo);
      req.state = "EXIT_VERIFIED";
      req.exitedAt = exitedAt;
      req.exitedVerifiedBy = warden.profileId;
      bump(exitedAt);
      addEvent(req, "EXIT_VERIFIED", exitedAt, warden.profileId, null, { source: "demo-seed" });
      addAudit(warden.profileId, "movement.verify_exit", "exit_request", id, `${profileById.get(warden.profileId)?.fullName} confirmed ${studentName(student.id)} went outside`, exitedAt, { hostelId: student.hostelId });
      notify(student.profileId, "exit_verified", "You have left the hostel", `Expected back: ${new Date(req.expectedReturnAt).toISOString()}. Confirm your return when you are back.`, exitedAt, { link: `/student/requests/${id}`, hostelId: student.hostelId, requestId: id, readAt: isoPlus(now, 999999) });
    }

    if (spec.overdueFlagMinAgo !== undefined && (req.state === "EXIT_VERIFIED" || req.state === "OVERDUE")) {
      const flaggedAt = isoMinus(now, spec.overdueFlagMinAgo);
      req.state = "OVERDUE";
      req.overdueFlaggedAt = flaggedAt;
      bump(flaggedAt);
      addEvent(req, "OVERDUE_FLAGGED", flaggedAt, null, null, { source: "system-sweep" });
      addAudit(null, "system.overdue_sweep", "exit_request", id, `${studentName(student.id)} flagged overdue (expected back earlier)`, flaggedAt, { hostelId: student.hostelId });
      notify(warden.profileId, "overdue_alert", `Overdue: ${studentName(student.id)}`, `${destination} · expected back before now. Please check.`, flaggedAt, { link: "/warden/coming-back", hostelId: student.hostelId, requestId: id });
      notify("p-owner", "overdue_alert", `Overdue student: ${studentName(student.id)}`, `${hostels.find((h) => h.id === student.hostelId)?.name} · warden notified`, flaggedAt, { link: "/owner/movement", hostelId: student.hostelId, requestId: id });
    }

    if (spec.returnConfirmMinAgo !== undefined && (req.state === "EXIT_VERIFIED" || req.state === "OVERDUE")) {
      const confirmedAt = isoMinus(now, spec.returnConfirmMinAgo);
      const wasLate = req.state === "OVERDUE" || !!req.overdueFlaggedAt;
      req.state = "RETURN_PENDING";
      req.returnConfirmedAt = confirmedAt;
      bump(confirmedAt);
      addEvent(req, "RETURN_CONFIRMED", confirmedAt, student.profileId, null, { lateReturn: wasLate, source: "demo-seed" });
      addAudit(student.profileId, "request.confirm_return", "exit_request", id, `${studentName(student.id)} confirmed they have returned`, confirmedAt, { hostelId: student.hostelId, lateReturn: wasLate });
      notify(warden.profileId, "return_confirmed", `${studentName(student.id)} says they have returned`, "Please confirm the return at the gate.", confirmedAt, { link: "/warden/coming-back", hostelId: student.hostelId, requestId: id });
    }

    if (spec.returnMinAgo !== undefined && (req.state === "RETURN_PENDING" || req.state === "EXIT_VERIFIED" || req.state === "OVERDUE")) {
      const returnedAt = isoMinus(now, spec.returnMinAgo);
      const early = new Date(returnedAt).getTime() < new Date(req.expectedReturnAt).getTime();
      const late = req.overdueFlaggedAt !== null || new Date(returnedAt).getTime() > new Date(req.expectedReturnAt).getTime();
      req.state = "RETURNED";
      req.returnedAt = returnedAt;
      req.returnVerifiedBy = warden.profileId;
      bump(returnedAt);
      addEvent(req, "RETURN_VERIFIED", returnedAt, warden.profileId, null, { earlyReturn: early, lateReturn: late, source: "demo-seed" });
      addAudit(warden.profileId, "movement.verify_return", "exit_request", id, `${profileById.get(warden.profileId)?.fullName} confirmed ${studentName(student.id)} returned`, returnedAt, { hostelId: student.hostelId, lateReturn: late });
      const read = spec.returnMinAgo > 90 ? isoMinus(now, spec.returnMinAgo - 4) : null;
      notify(student.profileId, "return_verified", "Return verified", "Your warden confirmed your return. Movement closed.", returnedAt, { link: `/student/requests/${id}`, hostelId: student.hostelId, requestId: id, readAt: read });
    }

    return req;
  }

  // ───────────────────────── Scenario requests (relative to now) ─────────────────────────
  // A. Pending approvals
  seedRequest({ studentId: "stu-004", category: "medical", destination: "City Care Hospital, Uppal", reasonText: "Fever and cold; doctor appointment at 6 pm.", submittedMinAgo: 35, expectedInMin: 240, hasPhoto: true });
  seedRequest({ studentId: "stu-005", category: "shopping", destination: "Uppal Market", reasonText: "Need to buy textbooks and stationery for semester exams.", submittedMinAgo: 80, expectedInMin: 180 });
  seedRequest({ studentId: "stu-006", category: "family", destination: "Home — Warangal", reasonText: "Father met with a minor accident; need to go home immediately.", submittedMinAgo: 8, expectedInMin: 600, isEmergency: true });
  seedRequest({ studentId: "stu-054", category: "medical", destination: "AIIMS Mangalagiri", reasonText: "Persistent headache; need a specialist consultation.", submittedMinAgo: 25, expectedInMin: 300 });
  seedRequest({ studentId: "stu-083", category: "academic", destination: "State Central Library, Afzalgunj", reasonText: "Reference books at the state library for the mini project.", submittedMinAgo: 55, expectedInMin: 240 });
  seedRequest({ studentId: "stu-119", category: "family", destination: "Secunderabad Railway Station (receive cousin)", reasonText: "Receive my cousin at the railway station.", submittedMinAgo: 110, expectedInMin: 120 });

  // B. Needs clarification
  seedRequest({ studentId: "stu-007", category: "medical", destination: "Local clinic", reasonText: "Not feeling well, going to a clinic nearby.", submittedMinAgo: 150, expectedInMin: 200, decision: "clarify", decisionMinAgo: 100, decisionNote: "Please mention the exact clinic address and who is accompanying you." });

  // C. Approved — awaiting physical departure verification
  seedRequest({ studentId: "stu-008", category: "personal", destination: "Bank branch, Uppal", reasonText: "Need to visit the bank branch for KYC update.", submittedMinAgo: 40, expectedInMin: 240, decision: "approve", decisionMinAgo: 20 });
  seedRequest({ studentId: "stu-009", category: "academic", destination: "College exam cell, Admin Block", reasonText: "Submit the scholarship form at the exam cell.", submittedMinAgo: 95, expectedInMin: 180, decision: "approve", decisionMinAgo: 75 });
  seedRequest({ studentId: "stu-055", category: "official", destination: "Collectorate, Medchal", reasonText: "Scholarship verification at the district office.", submittedMinAgo: 30, expectedInMin: 300, decision: "approve", decisionMinAgo: 10 });

  // D. Outside now (not overdue)
  seedRequest({ studentId: "stu-010", category: "shopping", destination: "City Centre Mall", reasonText: "Buy a new pair of shoes for the lab test.", submittedMinAgo: 90, expectedInMin: 200, decision: "approve", decisionMinAgo: 60, exitMinAgo: 40 });
  seedRequest({ studentId: "stu-011", category: "academic", destination: "Research lab, Block C", reasonText: "Meet the project guide at the city lab.", submittedMinAgo: 200, expectedInMin: 300, decision: "approve", decisionMinAgo: 170, exitMinAgo: 150 });
  seedRequest({ studentId: "stu-056", category: "medical", destination: "Apollo Clinic, Habsiguda", reasonText: "Dental check-up; appointment slip with the clinic.", submittedMinAgo: 120, expectedInMin: 240, decision: "approve", decisionMinAgo: 80, exitMinAgo: 60 });
  seedRequest({ studentId: "stu-084", category: "personal", destination: "Passport Seva Kendra, Secunderabad", reasonText: "Collect my renewed passport from the centre.", submittedMinAgo: 160, expectedInMin: 200, decision: "approve", decisionMinAgo: 125, exitMinAgo: 90 });
  seedRequest({ studentId: "stu-120", category: "official", destination: "Internship office, Hyderabad", reasonText: "Internship onboarding formalities at the company office.", submittedMinAgo: 70, expectedInMin: 180, decision: "approve", decisionMinAgo: 45, exitMinAgo: 30 });

  // E. Overdue
  seedRequest({ studentId: "stu-012", category: "family", destination: "Home — Nalgonda", reasonText: "Family function at home this evening.", submittedMinAgo: 320, expectedInMin: -180, decision: "approve", decisionMinAgo: 310, exitMinAgo: 300, overdueFlagMinAgo: 178 });
  seedRequest({ studentId: "stu-057", category: "personal", destination: "Home — Secunderabad", reasonText: "Mother is unwell; going home for the night.", submittedMinAgo: 1580, expectedInMin: -1200, decision: "approve", decisionMinAgo: 1560, exitMinAgo: 1550, overdueFlagMinAgo: 1198 });
  seedRequest({ studentId: "stu-085", category: "shopping", destination: "Lifestyle Store, Habsiguda", reasonText: "Festival shopping with family.", submittedMinAgo: 290, expectedInMin: -120, decision: "approve", decisionMinAgo: 260, exitMinAgo: 250, overdueFlagMinAgo: 118 });

  // F. Return confirmed by student — awaiting warden verification
  seedRequest({ studentId: "stu-013", category: "other", destination: "Secunderabad Railway Station (receive cousin)", reasonText: "Receive my cousin at the railway station.", submittedMinAgo: 260, expectedInMin: -30, decision: "approve", decisionMinAgo: 240, exitMinAgo: 230, overdueFlagMinAgo: 28, returnConfirmMinAgo: 10 });
  seedRequest({ studentId: "stu-058", category: "academic", destination: "State Central Library, Afzalgunj", reasonText: "Reference books at the state library for the mini project.", submittedMinAgo: 140, expectedInMin: 90, decision: "approve", decisionMinAgo: 120, exitMinAgo: 110, returnConfirmMinAgo: 5 });
  seedRequest({ studentId: "stu-086", category: "personal", destination: "Bank branch, Uppal", reasonText: "Need to visit the bank branch for KYC update.", submittedMinAgo: 190, expectedInMin: 60, decision: "approve", decisionMinAgo: 170, exitMinAgo: 165, returnConfirmMinAgo: 8 });

  // G. Returned today
  seedRequest({ studentId: "stu-014", category: "medical", destination: "Gandhi Hospital, Secunderabad", reasonText: "Fever and cold; doctor appointment at 6 pm.", submittedMinAgo: 380, expectedInMin: -60, decision: "approve", decisionMinAgo: 365, exitMinAgo: 360, overdueFlagMinAgo: 58, returnMinAgo: 40 });
  seedRequest({ studentId: "stu-015", category: "academic", destination: "Project guide's office, ACE Campus", reasonText: "Meet the project guide at the city lab.", submittedMinAgo: 210, expectedInMin: 120, decision: "approve", decisionMinAgo: 190, exitMinAgo: 180, returnConfirmMinAgo: 24, returnMinAgo: 20 });
  seedRequest({ studentId: "stu-059", category: "shopping", destination: "Uppal Market", reasonText: "Need to buy textbooks and stationery for semester exams.", submittedMinAgo: 310, expectedInMin: 60, decision: "approve", decisionMinAgo: 295, exitMinAgo: 300, returnMinAgo: 60 });

  // H. Historical returned requests across the last 29 days
  const historicalStudentIds = [
    ...Array.from({ length: 30 }, (_, i) => `stu-${String(16 + i).padStart(3, "0")}`),
    ...Array.from({ length: 14 }, (_, i) => `stu-${String(60 + i).padStart(3, "0")}`),
    ...Array.from({ length: 18 }, (_, i) => `stu-${String(87 + i).padStart(3, "0")}`),
    ...Array.from({ length: 6 }, (_, i) => `stu-${String(121 + i).padStart(3, "0")}`),
  ];
  for (let i = 0; i < 30; i++) {
    const studentId = historicalStudentIds[Math.floor(rng() * historicalStudentIds.length)];
    const category = weightedPick(rng, REASON_WEIGHTS);
    const day = 1 + Math.floor(rng() * 28);
    const hour = 9 + Math.floor(rng() * 10); // 9am – 6pm local-ish
    const exitAgoMin = day * 1440 - hour * 60;
    const durationMin = 60 + Math.floor(rng() * 240);
    const submittedAgo = exitAgoMin + 25 + Math.floor(rng() * 50);
    const decidedAgo = exitAgoMin + 8 + Math.floor(rng() * 14);
    const isLate = rng() < 0.22;
    const expectedAt = now.getTime() - exitAgoMin * 60000 + durationMin * 60000;
    const expectedInMin = Math.round((expectedAt - now.getTime()) / 60000);
    // Signed offset from the expected return time in minutes: negative = came
    // back early (further in the past), positive = came back late.
    const returnOffsetMin = isLate ? 15 + Math.floor(rng() * 70) : -Math.round(5 + rng() * 20);
    // expectedInMin is negative (past). returnedMinAgo = -expectedInMin - offset.
    const returnedMinAgo = Math.max(1, -expectedInMin - returnOffsetMin);
    const late = isLate;
    // Overdue flag is raised 2 minutes after the expected return time.
    const lateFlagMinAgo = late ? Math.max(1, -expectedInMin - 2) : undefined;
    // Student confirms return 4 minutes before the warden verifies it.
    const confirmedMinAgo = late ? returnedMinAgo + 4 : undefined;
    seedRequest({
      studentId,
      category,
      submittedMinAgo: submittedAgo,
      expectedInMin,
      decision: "approve",
      decisionMinAgo: decidedAgo,
      exitMinAgo: exitAgoMin,
      overdueFlagMinAgo: late ? lateFlagMinAgo : undefined,
      returnConfirmMinAgo: confirmedMinAgo,
      returnMinAgo: Math.max(1, returnedMinAgo),
    });
  }

  // H2. Repeat-exit identities — deterministic students with several exits in
  // the last 29 days (including home visits with reasons and late returns), so
  // the owner's repeat-requester intelligence is meaningful in demo data.
  const repeatSpecs: {
    studentId: string;
    category: ReasonCategory;
    destination: string;
    reasonText: string;
    daysAgo: number;
    extraMin?: number;
    durationMin?: number;
    lateMin?: number;
  }[] = [
    // Kaveri — repeated home visits to Warangal (family reasons) plus local errands.
    { studentId: "stu-004", category: "family", destination: "Home — Warangal", reasonText: "Mother is unwell; going home for the night.", daysAgo: 2, extraMin: 40, durationMin: 600 },
    { studentId: "stu-004", category: "medical", destination: "City Care Hospital, Uppal", reasonText: "Fever and cold; doctor appointment at 6 pm.", daysAgo: 6, extraMin: 10, durationMin: 180 },
    { studentId: "stu-004", category: "family", destination: "Home — Warangal", reasonText: "Family function at home this evening.", daysAgo: 10, extraMin: 90, durationMin: 540, lateMin: 45 },
    { studentId: "stu-004", category: "personal", destination: "Bank branch, Uppal", reasonText: "Need to visit the bank branch for KYC update.", daysAgo: 15, extraMin: 20, durationMin: 120 },
    { studentId: "stu-004", category: "family", destination: "Home — Warangal", reasonText: "Father met with a minor accident; need to go home immediately.", daysAgo: 21, extraMin: 60, durationMin: 720 },
    // Kaveri — frequent local exits (no home visits), one late return.
    { studentId: "stu-020", category: "shopping", destination: "Uppal Market", reasonText: "Need to buy textbooks and stationery for semester exams.", daysAgo: 1, extraMin: 30, durationMin: 150 },
    { studentId: "stu-020", category: "medical", destination: "Apollo Clinic, Habsiguda", reasonText: "Dental check-up; appointment slip with the clinic.", daysAgo: 4, extraMin: 80, durationMin: 180 },
    { studentId: "stu-020", category: "personal", destination: "Passport Seva Kendra, Secunderabad", reasonText: "Collect my renewed passport from the centre.", daysAgo: 9, extraMin: 15, durationMin: 240, lateMin: 35 },
    { studentId: "stu-020", category: "shopping", destination: "City Centre Mall", reasonText: "Buy a new pair of shoes for the lab test.", daysAgo: 14, extraMin: 45, durationMin: 180 },
    { studentId: "stu-020", category: "academic", destination: "State Central Library, Afzalgunj", reasonText: "Reference books at the state library for the mini project.", daysAgo: 19, extraMin: 20, durationMin: 210 },
    // Krishna — repeated home visits to Nalgonda with family reasons.
    { studentId: "stu-090", category: "family", destination: "Home — Nalgonda", reasonText: "Mother is unwell; going home for the night.", daysAgo: 3, extraMin: 50, durationMin: 600 },
    { studentId: "stu-090", category: "shopping", destination: "Uppal Market", reasonText: "Festival shopping with family.", daysAgo: 8, extraMin: 30, durationMin: 150 },
    { studentId: "stu-090", category: "family", destination: "Home — Nalgonda", reasonText: "Family function at home this evening.", daysAgo: 13, extraMin: 70, durationMin: 540, lateMin: 25 },
    { studentId: "stu-090", category: "medical", destination: "Gandhi Hospital, Secunderabad", reasonText: "Persistent headache; need a specialist consultation.", daysAgo: 20, extraMin: 15, durationMin: 240 },
    // Godavari — home visits plus an official errand.
    { studentId: "stu-060", category: "family", destination: "Home — Warangal", reasonText: "Family function at home this evening.", daysAgo: 2, extraMin: 25, durationMin: 540 },
    { studentId: "stu-060", category: "official", destination: "Collectorate, Medchal", reasonText: "Scholarship verification at the district office.", daysAgo: 7, extraMin: 65, durationMin: 180 },
    { studentId: "stu-060", category: "family", destination: "Home — Secunderabad", reasonText: "Mother is unwell; going home for the night.", daysAgo: 12, extraMin: 35, durationMin: 480, lateMin: 30 },
    { studentId: "stu-060", category: "shopping", destination: "City Centre Mall", reasonText: "Buy a new pair of shoes for the lab test.", daysAgo: 18, extraMin: 55, durationMin: 180 },
  ];
  for (const spec of repeatSpecs) {
    const ageMin = spec.daysAgo * 1440 + (spec.extraMin ?? 0);
    const duration = spec.durationMin ?? 180;
    const expectedAgo = Math.max(60, ageMin - 25 - duration);
    const late = spec.lateMin ?? 0;
    const returnMinAgo = late > 0 ? Math.max(1, expectedAgo - late) : expectedAgo + 8;
    seedRequest({
      studentId: spec.studentId,
      category: spec.category,
      destination: spec.destination,
      reasonText: spec.reasonText,
      submittedMinAgo: ageMin,
      expectedInMin: -expectedAgo,
      decision: "approve",
      decisionMinAgo: Math.max(1, ageMin - 8),
      exitMinAgo: Math.max(1, ageMin - 25),
      overdueFlagMinAgo: late > 0 ? Math.max(1, expectedAgo - 2) : undefined,
      returnConfirmMinAgo: late > 0 ? returnMinAgo + 5 : undefined,
      returnMinAgo,
    });
  }

  // I. Rejected
  seedRequest({ studentId: "stu-016", category: "medical", destination: "Local clinic", reasonText: "Not feeling well, going to a clinic nearby.", submittedMinAgo: 2900, expectedInMin: -2600, decision: "reject", decisionMinAgo: 2880, decisionNote: "Please share the clinic appointment slip or come with your guardian." });
  seedRequest({ studentId: "stu-060", category: "other", destination: "Friend's house, LB Nagar", reasonText: "Attend a friend's birthday party.", submittedMinAgo: 5900, expectedInMin: -5400, decision: "reject", decisionMinAgo: 5870, decisionNote: "Late-night return requested; please request again for an earlier time." });

  // J. Cancelled
  seedRequest({ studentId: "stu-017", category: "shopping", destination: "City Centre Mall", reasonText: "Festival shopping with family.", submittedMinAgo: 4400, expectedInMin: -4100, decision: "cancel", decisionMinAgo: 4380, decisionNote: "Plan changed." });
  seedRequest({ studentId: "stu-061", category: "academic", destination: "State Central Library, Afzalgunj", reasonText: "Reference books at the state library for the mini project.", submittedMinAgo: 7300, expectedInMin: -7000, decision: "cancel", decisionMinAgo: 7280, decisionNote: "Library closed for the holiday." });

  // Assign a couple of approved corrections overlays on historical requests.
  const returnedReqs = requests.filter((r) => r.state === "RETURNED");
  const correctedTarget = returnedReqs.length > 6 ? returnedReqs[6] : null;
  if (correctedTarget) {
    correctedTarget.correctedFields = { destination: "Gandhi Hospital, Secunderabad (corrected from gate slip)" };
    const appliedAt = isoMinus(now, 60 * 24 * 2);
    corrections.push({
      id: "corr-0001",
      requestId: correctedTarget.id,
      requestedBy: "p-warden-1",
      reason: "The gate slip shows the student went to the Government General Hospital, not the local clinic recorded at submission.",
      proposedChanges: { destination: "Gandhi Hospital, Secunderabad (corrected from gate slip)" },
      status: "approved",
      reviewedBy: "p-owner",
      reviewedAt: appliedAt,
      reviewNote: "Verified against the gate register photo shared by the warden.",
      createdAt: isoMinus(now, 60 * 24 * 2 + 180),
    });
    addAudit("p-warden-1", "correction.request", "exit_request", correctedTarget.id, "Lakshmi Devi requested a correction to destination", isoMinus(now, 60 * 24 * 2 + 180), { correctionId: "corr-0001" });
    addAudit("p-owner", "correction.approve", "exit_request", correctedTarget.id, "Dr. Rajeshwari Prasad approved a correction to destination", appliedAt, { correctionId: "corr-0001" });
  }
  const pendingCorrectionTarget = returnedReqs.length > 9 ? returnedReqs[9] : null;
  if (pendingCorrectionTarget) {
    corrections.push({
      id: "corr-0002",
      requestId: pendingCorrectionTarget.id,
      requestedBy: "p-warden-2",
      reason: "Expected return time was written as 8:30 pm on the gate slip, but the form shows 7:30 pm. Please correct it.",
      proposedChanges: { expectedReturnAt: isoMinus(now, 60 * 24 * 4) },
      status: "pending",
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: isoMinus(now, 180),
    });
    addAudit("p-warden-2", "correction.request", "exit_request", pendingCorrectionTarget.id, "Srinivas Rao requested a correction to expected return time", isoMinus(now, 180), { correctionId: "corr-0002" });
  }

  // Attach geofence evidence to the seeded return confirmations so the warden
  // verification screens can show realistic evidence without any live GPS.
  for (const r of requests) {
    if (r.state !== "RETURN_PENDING" || !r.returnConfirmedAt) continue;
    const hostel = hostels.find((h) => h.id === r.hostelId);
    if (!hostel || typeof hostel.latitude !== "number" || typeof hostel.longitude !== "number") continue;
    const offset = 0.0004; // ~45 m north of the gate
    r.returnEvidence = {
      method: "geofence",
      location: {
        latitude: hostel.latitude + offset,
        longitude: hostel.longitude,
        accuracyM: 24,
        capturedAt: r.returnConfirmedAt,
        distanceM: 44,
        radiusM: hostel.geofenceRadiusM ?? 250,
        eligible: true,
        reason: "eligible",
        submittedAt: r.returnConfirmedAt,
        attempt: 1,
      },
    };
  }

  // ───────────────────────── Emergency events (fictional demo records) ─────────────────────────
  function seedEmergency(spec: {
    studentId: string;
    type: EmergencyType;
    note: string;
    status: EmergencyStatus;
    createdMinAgo: number;
    ackMinAgo?: number;
    acknowledgedBy?: string;
    resolvedMinAgo?: number;
    resolvedBy?: string;
    resolutionNote?: string;
    escalatedMinAgo?: number;
  }): EmergencyEvent {
    emergencySeq += 1;
    const student = studentById.get(spec.studentId);
    if (!student) throw new Error(`Seed student missing: ${spec.studentId}`);
    const createdAt = isoMinus(now, spec.createdMinAgo);
    const ev: EmergencyEvent = {
      id: `emg-${String(emergencySeq).padStart(4, "0")}`,
      studentId: student.id,
      hostelId: student.hostelId,
      type: spec.type,
      note: spec.note,
      status: spec.status,
      createdAt,
      acknowledgedAt: spec.ackMinAgo !== undefined ? isoMinus(now, spec.ackMinAgo) : null,
      acknowledgedBy: spec.acknowledgedBy ?? null,
      resolvedAt: spec.resolvedMinAgo !== undefined ? isoMinus(now, spec.resolvedMinAgo) : null,
      resolvedBy: spec.resolvedBy ?? null,
      resolutionNote: spec.resolutionNote ?? null,
      escalatedAt: spec.escalatedMinAgo !== undefined ? isoMinus(now, spec.escalatedMinAgo) : null,
      source: "student-app",
    };
    emergencyEvents.push(ev);
    addAudit(student.profileId, "emergency.report", "emergency", ev.id, `${studentName(student.id)} raised an emergency (${spec.type})`, createdAt, { hostelId: student.hostelId, type: spec.type });
    return ev;
  }

  seedEmergency({
    studentId: "stu-012",
    type: "medical",
    note: "Feeling dizzy at the gate after returning; need the warden to check on me.",
    status: "acknowledged",
    createdMinAgo: 22,
    ackMinAgo: 18,
    acknowledgedBy: "p-warden-1",
  });
  seedEmergency({
    studentId: "stu-058",
    type: "contact_warden",
    note: "Need to speak to the warden about an urgent family call.",
    status: "open",
    createdMinAgo: 4,
  });
  seedEmergency({
    studentId: "stu-014",
    type: "safety",
    note: "Unsafe lighting near the back gate while returning at night.",
    status: "resolved",
    createdMinAgo: 60 * 26,
    ackMinAgo: 60 * 26 - 4,
    acknowledgedBy: "p-warden-1",
    resolvedMinAgo: 60 * 25,
    resolvedBy: "p-warden-1",
    resolutionNote: "Security informed; student escorted back safely.",
  });

  // ───────────────────────── Announcements, complaints, maintenance, visitors ─────────────────────────
  const announcements: Announcement[] = [
    {
      id: "ann-1",
      hostelId: "h-kaveri",
      title: "Water supply maintenance in Block B",
      body: "Water supply in Block B will be paused on Saturday from 10 am to 1 pm for tank cleaning. Please store water in advance.",
      createdBy: "p-warden-1",
      createdAt: isoMinus(now, 60 * 26),
      pinned: true,
    },
    {
      id: "ann-2",
      hostelId: null,
      title: "Night roll call moves to 9:30 pm during exam week",
      body: "During the end-semester examination week (next Monday to Friday), night roll call will be at 9:30 pm in all hostels. Wardens will share the exact schedule.",
      createdBy: "p-owner",
      createdAt: isoMinus(now, 60 * 52),
      pinned: true,
    },
    {
      id: "ann-3",
      hostelId: "h-kaveri",
      title: "Mess menu updated for this month",
      body: "The revised vegetarian mess menu is on the notice board and at the mess counter. Feedback can be given to the warden office.",
      createdBy: "p-warden-1",
      createdAt: isoMinus(now, 60 * 80),
      pinned: false,
    },
  ];

  const complaints: Complaint[] = [
    { id: "cmp-1", studentId: "stu-020", hostelId: "h-kaveri", category: "Mess", title: "Dinner is served cold on weekends", description: "Requesting the mess team to keep the food warm during weekend dinner.", status: "in_review", createdAt: isoMinus(now, 60 * 30) },
    { id: "cmp-2", studentId: "stu-087", hostelId: "h-krishna", category: "Cleanliness", title: "Corridor lights not working on floor 2", description: "Two tube lights in the second-floor corridor are not working since Monday.", status: "open", createdAt: isoMinus(now, 60 * 10) },
    { id: "cmp-3", studentId: "stu-070", hostelId: "h-godavari", category: "Wi-Fi", title: "Slow Wi-Fi near study room", description: "Wi-Fi in the study room is very slow in the evenings.", status: "resolved", createdAt: isoMinus(now, 60 * 96) },
  ];

  const maintenance: MaintenanceRequest[] = [
    { id: "mnt-1", hostelId: "h-kaveri", roomId: arjunRoom.id, title: "Ceiling fan making noise", description: "Fan in A-204 makes a rattling sound at speed 3.", priority: "medium", status: "in_progress", createdAt: isoMinus(now, 60 * 20) },
    { id: "mnt-2", hostelId: "h-krishna", roomId: null, title: "Second-floor corridor lights", description: "Two tube lights need replacement.", priority: "high", status: "assigned", createdAt: isoMinus(now, 60 * 9) },
    { id: "mnt-3", hostelId: "h-godavari", roomId: null, title: "Bathroom tap leaking", description: "Tap in the common bathroom on the ground floor is leaking.", priority: "low", status: "open", createdAt: isoMinus(now, 60 * 50) },
  ];

  const visitors: VisitorRecord[] = [
    { id: "vis-1", hostelId: "h-kaveri", studentId: "stu-001", visitorName: "Srinivas Reddy", relation: "Father", purpose: "Parent visit", checkInAt: isoMinus(now, 60 * 24 * 3), checkOutAt: isoMinus(now, 60 * 24 * 3 - 55) },
    { id: "vis-2", hostelId: "h-kaveri", studentId: "stu-008", visitorName: "Ramesh Naidu", relation: "Uncle", purpose: "Deliver documents", checkInAt: isoMinus(now, 60 * 24), checkOutAt: isoMinus(now, 60 * 24 - 25) },
    { id: "vis-3", hostelId: "h-krishna", studentId: "stu-003", visitorName: "Lakshmi Sharma", relation: "Mother", purpose: "Parent visit", checkInAt: isoMinus(now, 60 * 48), checkOutAt: isoMinus(now, 60 * 48 - 40) },
  ];

  // ───────────────────────── Hostel staff, canteen, print / xerox modules ─────────────────────────
  const staffSeed: { hostelId: string; fullName: string; role: StaffMember["role"]; phone: string }[] = [
    { hostelId: "h-kaveri", fullName: "Venkatesh Rao", role: "assistant_warden", phone: "+91 00000 51001" },
    { hostelId: "h-kaveri", fullName: "Lakshmi Bai", role: "caretaker", phone: "+91 00000 51002" },
    { hostelId: "h-kaveri", fullName: "Ramesh Kumar", role: "cook", phone: "+91 00000 51003" },
    { hostelId: "h-godavari", fullName: "Suresh Yadav", role: "assistant_warden", phone: "+91 00000 51004" },
    { hostelId: "h-godavari", fullName: "Meena Kumari", role: "housekeeping", phone: "+91 00000 51005" },
    { hostelId: "h-godavari", fullName: "Anil Deshmukh", role: "security", phone: "+91 00000 51006" },
    { hostelId: "h-krishna", fullName: "Kavitha Rao", role: "assistant_warden", phone: "+91 00000 51007" },
    { hostelId: "h-krishna", fullName: "Sunita Sharma", role: "caretaker", phone: "+91 00000 51008" },
    { hostelId: "h-krishna", fullName: "Prakash Naidu", role: "maintenance", phone: "+91 00000 51009" },
    { hostelId: "h-narmada", fullName: "Mohan Das", role: "assistant_warden", phone: "+91 00000 51010" },
    { hostelId: "h-narmada", fullName: "Shanti Devi", role: "office", phone: "+91 00000 51011" },
  ];
  const staff: StaffMember[] = staffSeed.map((s, index) => ({
    id: `staff-${index + 1}`,
    hostelId: s.hostelId,
    fullName: s.fullName,
    role: s.role,
    employeeId: `S-${1001 + index}`,
    phone: s.phone,
    status: "active",
    createdAt: isoMinus(now, 60 * 24 * 180),
  }));

  const canteenMenu: CanteenMenuItem[] = [
    { id: "menu-1", name: "Idli (2 pcs) with Sambar", category: "breakfast", price: 30, vegetarian: true, available: true, createdAt: isoMinus(now, 60 * 24 * 60), updatedAt: isoMinus(now, 60 * 24 * 10) },
    { id: "menu-2", name: "Masala Dosa", category: "breakfast", price: 45, vegetarian: true, available: true, createdAt: isoMinus(now, 60 * 24 * 60), updatedAt: isoMinus(now, 60 * 24 * 10) },
    { id: "menu-3", name: "Poori Bhaji", category: "breakfast", price: 40, vegetarian: true, available: true, createdAt: isoMinus(now, 60 * 24 * 60), updatedAt: isoMinus(now, 60 * 24 * 10) },
    { id: "menu-4", name: "Veg Meals (Rice, Dal, Curry)", category: "meals", price: 70, vegetarian: true, available: true, createdAt: isoMinus(now, 60 * 24 * 60), updatedAt: isoMinus(now, 60 * 24 * 10) },
    { id: "menu-5", name: "Egg Fried Rice", category: "meals", price: 85, vegetarian: false, available: true, createdAt: isoMinus(now, 60 * 24 * 60), updatedAt: isoMinus(now, 60 * 24 * 10) },
    { id: "menu-6", name: "Chicken Biryani", category: "meals", price: 140, vegetarian: false, available: true, createdAt: isoMinus(now, 60 * 24 * 60), updatedAt: isoMinus(now, 60 * 24 * 10) },
    { id: "menu-7", name: "Samosa", category: "snacks", price: 15, vegetarian: true, available: true, createdAt: isoMinus(now, 60 * 24 * 60), updatedAt: isoMinus(now, 60 * 24 * 10) },
    { id: "menu-8", name: "Veg Puff", category: "snacks", price: 20, vegetarian: true, available: true, createdAt: isoMinus(now, 60 * 24 * 60), updatedAt: isoMinus(now, 60 * 24 * 10) },
    { id: "menu-9", name: "Masala Chai", category: "beverages", price: 12, vegetarian: true, available: true, createdAt: isoMinus(now, 60 * 24 * 60), updatedAt: isoMinus(now, 60 * 24 * 10) },
    { id: "menu-10", name: "Cold Coffee", category: "beverages", price: 35, vegetarian: true, available: true, createdAt: isoMinus(now, 60 * 24 * 60), updatedAt: isoMinus(now, 60 * 24 * 10) },
    { id: "menu-11", name: "Lemon Soda", category: "beverages", price: 20, vegetarian: true, available: true, createdAt: isoMinus(now, 60 * 24 * 60), updatedAt: isoMinus(now, 60 * 24 * 10) },
    { id: "menu-12", name: "Chocolate Brownie", category: "snacks", price: 45, vegetarian: true, available: false, createdAt: isoMinus(now, 60 * 24 * 60), updatedAt: isoMinus(now, 60 * 24 * 2) },
  ];

  const canteenOrders: CanteenOrder[] = [
    {
      id: "ord-1",
      code: "CQ-1001",
      orderedBy: "p-stu-001",
      hostelId: "h-kaveri",
      lines: [
        { menuItemId: "menu-7", name: "Samosa", price: 15, quantity: 2 },
        { menuItemId: "menu-9", name: "Masala Chai", price: 12, quantity: 1 },
      ],
      total: 42,
      status: "placed",
      note: "Less spicy chutney please",
      createdAt: isoMinus(now, 12),
      updatedAt: isoMinus(now, 12),
      statusUpdatedBy: null,
    },
    {
      id: "ord-2",
      code: "CQ-1002",
      orderedBy: "p-stu-002",
      hostelId: "h-godavari",
      lines: [
        { menuItemId: "menu-4", name: "Veg Meals (Rice, Dal, Curry)", price: 70, quantity: 1 },
        { menuItemId: "menu-10", name: "Cold Coffee", price: 35, quantity: 1 },
      ],
      total: 105,
      status: "preparing",
      note: "",
      createdAt: isoMinus(now, 22),
      updatedAt: isoMinus(now, 17),
      statusUpdatedBy: "p-monitor",
    },
    {
      id: "ord-3",
      code: "CQ-1003",
      orderedBy: "p-stu-003",
      hostelId: "h-krishna",
      lines: [{ menuItemId: "menu-6", name: "Chicken Biryani", price: 140, quantity: 1 }],
      total: 140,
      status: "ready",
      note: "Pack for takeaway",
      createdAt: isoMinus(now, 35),
      updatedAt: isoMinus(now, 28),
      statusUpdatedBy: "p-monitor",
    },
    {
      id: "ord-4",
      code: "CQ-1004",
      orderedBy: "p-stu-001",
      hostelId: "h-kaveri",
      lines: [{ menuItemId: "menu-1", name: "Idli (2 pcs) with Sambar", price: 30, quantity: 2 }],
      total: 60,
      status: "completed",
      note: "",
      createdAt: isoMinus(now, 60 * 3),
      updatedAt: isoMinus(now, 60 * 2.6),
      statusUpdatedBy: "p-monitor",
    },
  ];

  const printJobs: PrintJob[] = [
    {
      id: "job-1",
      code: "PR-1001",
      submittedBy: "p-stu-001",
      hostelId: "h-kaveri",
      fileName: "data-structures-notes.pdf",
      pages: 24,
      copies: 1,
      colorMode: "bw",
      sides: "double",
      notes: "Print all pages",
      unitPrice: 2,
      total: 48,
      status: "submitted",
      createdAt: isoMinus(now, 8),
      updatedAt: isoMinus(now, 8),
      statusUpdatedBy: null,
    },
    {
      id: "job-2",
      code: "PR-1002",
      submittedBy: "p-stu-002",
      hostelId: "h-godavari",
      fileName: "ece-lab-record.pdf",
      pages: 32,
      copies: 2,
      colorMode: "bw",
      sides: "single",
      notes: "Spiral binding not needed",
      unitPrice: 2,
      total: 128,
      status: "printing",
      createdAt: isoMinus(now, 20),
      updatedAt: isoMinus(now, 14),
      statusUpdatedBy: "p-monitor",
    },
    {
      id: "job-3",
      code: "PR-1003",
      submittedBy: "p-stu-003",
      hostelId: "h-krishna",
      fileName: "seminar-slides.pdf",
      pages: 12,
      copies: 1,
      colorMode: "color",
      sides: "double",
      notes: "Colour print for seminar",
      unitPrice: 10,
      total: 120,
      status: "ready",
      createdAt: isoMinus(now, 45),
      updatedAt: isoMinus(now, 30),
      statusUpdatedBy: "p-monitor",
    },
    {
      id: "job-4",
      code: "PR-1004",
      submittedBy: "p-stu-001",
      hostelId: "h-kaveri",
      fileName: "id-card-copy.pdf",
      pages: 2,
      copies: 2,
      colorMode: "bw",
      sides: "single",
      notes: "",
      unitPrice: 2,
      total: 8,
      status: "collected",
      createdAt: isoMinus(now, 60 * 2),
      updatedAt: isoMinus(now, 60 * 1.8),
      statusUpdatedBy: "p-monitor",
    },
  ];

  // Admin seed audit entries (older than workflow events).
  const seedAuditBase = isoMinus(now, 60 * 24 * 300);
  addAudit("p-owner", "institution.configure", "institution", "inst-1", "Institution profile configured for ACE Engineering College", seedAuditBase);
  for (const h of hostels) {
    addAudit("p-owner", "hostel.create", "hostel", h.id, `Hostel created: ${h.name} (${h.code})`, isoMinus(now, 60 * 24 * 240), { capacity: h.capacity, type: h.type });
  }
  for (const w of wardens.filter((x) => x.status === "active")) {
    addAudit("p-owner", "warden.assign", "warden", w.id, `Warden assigned to hostel(s): ${w.hostelIds.map((id) => hostels.find((h) => h.id === id)?.name).join(", ")}`, isoMinus(now, 60 * 24 * 200), { profileId: w.profileId });
  }
  addAudit("p-owner", "settings.update", "settings", "inst-1", "Institutional settings reviewed", isoMinus(now, 60 * 24 * 45), { approvalSlaMinutes: 60 });

  // Sort logs/events chronologically (append-only logs read oldest → newest).
  auditLogs.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  events.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));

  // Add unread owner alert notifications for overdue items (recent).
  const overdueReqs = requests.filter((r) => r.state === "OVERDUE");
  for (const r of overdueReqs.slice(0, 2)) {
    notify("p-owner", "overdue_alert", `Overdue follow-up: ${studentName(r.studentId)}`, `${hostels.find((h) => h.id === r.hostelId)?.name} · warden has been alerted`, isoMinus(now, 15), { link: "/owner/movement", hostelId: r.hostelId, requestId: r.id });
  }
  notify("p-owner", "announcement", "Weekly summary is ready", "Open Reports to review last week's movement summary and export it.", isoMinus(now, 60 * 5), { link: "/owner/reports", readAt: isoMinus(now, 60 * 4) });

  return {
    version: DEMO_DB_VERSION,
    seededAt: now.toISOString(),
    institution,
    campuses,
    departments: DEPARTMENTS,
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
