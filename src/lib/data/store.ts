import { DomainError } from "@/lib/domain/errors";
import type { ClientSession, DemoDb, Profile } from "@/lib/domain/types";
import { applyCommand, withOverdueSweep, type Command } from "./commands";
import { DEMO_DB_VERSION, generateDemoDb } from "./seed";

export const DEMO_DB_KEY = "hostelos.demo.db.v1";
export const DEMO_SESSION_KEY = "hostelos.demo.session.v1";
export const DEMO_PASSWORD = "demo1234";

export type DataBackend = "demo" | "supabase";

export function configuredBackend(): DataBackend {
  return process.env.NEXT_PUBLIC_DATA_BACKEND === "supabase" ? "supabase" : "demo";
}

export interface StoreState {
  ready: boolean;
  /** True while a remote (Supabase) snapshot is loading. */
  syncing: boolean;
  db: DemoDb | null;
  session: ClientSession | null;
  backend: DataBackend;
  /** Set when the Supabase backend failed to load (demo mode never sets this). */
  error: string | null;
}

const SERVER_SNAPSHOT: StoreState = {
  ready: false,
  syncing: false,
  db: null,
  session: null,
  backend: "demo",
  error: null,
};

function isValidDb(value: unknown): value is DemoDb {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<DemoDb>;
  return (
    typeof v.version === "number" &&
    typeof v.seededAt === "string" &&
    !!v.institution &&
    Array.isArray(v.profiles) &&
    Array.isArray(v.requests) &&
    Array.isArray(v.events) &&
    Array.isArray(v.auditLogs) &&
    typeof v.auditSeq === "number"
  );
}

function readStorage(key: string): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (typeof window === "undefined") return;
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode / quota); the app still works in memory.
  }
}

export type Listener = () => void;

/**
 * Demo data store: deterministic seed + localStorage persistence + immutable
 * command reducer. Demo data is never sent to a server.
 */
export class DemoStore {
  private state: StoreState = { ...SERVER_SNAPSHOT, backend: "demo" };
  private listeners = new Set<Listener>();
  private hydrated = false;

  getSnapshot = (): StoreState => this.state;
  getServerSnapshot = (): StoreState => SERVER_SNAPSHOT;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    if (!this.hydrated) this.hydrate();
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(patch: Partial<StoreState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  private persist(db: DemoDb | null, session: ClientSession | null): void {
    if (db) writeStorage(DEMO_DB_KEY, JSON.stringify(db));
    if (session) writeStorage(DEMO_SESSION_KEY, JSON.stringify(session));
    else writeStorage(DEMO_SESSION_KEY, null);
  }

  hydrate = (): void => {
    if (this.hydrated) return;
    this.hydrated = true;
    const now = new Date();
    let db: DemoDb | null = null;
    const rawDb = readStorage(DEMO_DB_KEY);
    if (rawDb) {
      try {
        const parsed: unknown = JSON.parse(rawDb);
        if (isValidDb(parsed) && parsed.version === DEMO_DB_VERSION) db = parsed;
      } catch {
        db = null;
      }
    }
    if (!db) {
      db = withOverdueSweep(generateDemoDb(now), now);
    } else {
      // Lazily flag requests that became overdue since the snapshot was saved.
      db = withOverdueSweep(db, now);
    }
    let session: ClientSession | null = null;
    const rawSession = readStorage(DEMO_SESSION_KEY);
    if (rawSession) {
      try {
        const parsed = JSON.parse(rawSession) as Partial<ClientSession>;
        const profile = db.profiles.find((p) => p.id === parsed.profileId);
        if (profile && profile.status === "active" && typeof parsed.signedInAt === "string") {
          session = { profileId: profile.id, signedInAt: parsed.signedInAt };
        }
      } catch {
        session = null;
      }
    }
    this.persist(db, session);
    this.state = { ready: true, syncing: false, db, session, backend: "demo", error: null };
    for (const l of this.listeners) l();
  };

  /** Reset demo data to a fresh deterministic seed and clear the session. */
  reset = (now: Date = new Date()): void => {
    const db = generateDemoDb(now);
    this.persist(db, null);
    this.hydrated = true;
    if (this.state.db !== db || this.state.session !== null || !this.state.ready) {
      this.state = { ...this.state, ready: true, db, session: null, error: null };
      for (const l of this.listeners) l();
    }
  };

  signInWithProfile = (profileId: string, now: Date = new Date()): ClientSession => {
    if (!this.hydrated) this.hydrate();
    const db = this.state.db;
    if (!db) throw new DomainError("INTERNAL", "Demo data is not ready yet.");
    const profile = db.profiles.find((p) => p.id === profileId);
    if (!profile) throw new DomainError("NOT_AUTHENTICATED", "Account not found.");
    if (profile.status !== "active") {
      throw new DomainError("FORBIDDEN", "This account is inactive. Contact the hostel office.");
    }
    const session: ClientSession = { profileId, signedInAt: now.toISOString() };
    const next = applyCommand(db, profileId, { type: "auth.recordSignIn" }, now);
    this.persist(next, session);
    this.emit({ db: next, session });
    return session;
  };

  signInWithEmail = (email: string, password: string, now: Date = new Date()): ClientSession => {
    if (!this.hydrated) this.hydrate();
    const db = this.state.db;
    if (!db) throw new DomainError("INTERNAL", "Demo data is not ready yet.");
    const profile = db.profiles.find((p) => p.email.toLowerCase() === email.trim().toLowerCase());
    if (!profile || password !== DEMO_PASSWORD) {
      throw new DomainError("NOT_AUTHENTICATED", "Invalid email or password. Demo accounts use password demo1234.");
    }
    return this.signInWithProfile(profile.id, now);
  };

  signOut = (): void => {
    if (!this.hydrated) this.hydrate();
    writeStorage(DEMO_SESSION_KEY, null);
    if (this.state.session !== null) this.emit({ session: null });
  };

  dispatch = (command: Command, now: Date = new Date()): DemoDb => {
    if (!this.hydrated) this.hydrate();
    const db = this.state.db;
    if (!db) throw new DomainError("INTERNAL", "Demo data is not ready yet.");
    const profileId = this.state.session?.profileId ?? null;
    const next = applyCommand(db, profileId, command, now);
    this.persist(next, this.state.session);
    this.emit({ db: next });
    return next;
  };

  /** Idempotent system sweep; safe to call on page load / interval. */
  sweepOverdue = (now: Date = new Date()): DemoDb | null => {
    if (!this.hydrated) this.hydrate();
    const db = this.state.db;
    if (!db) return null;
    const next = withOverdueSweep(db, now);
    if (next !== db) {
      this.persist(next, this.state.session);
      this.emit({ db: next });
    }
    return next;
  };

  /** Used only by the Supabase backend to publish freshly loaded snapshots. */
  replaceRemoteState = (db: DemoDb, session: ClientSession | null, error: string | null = null): void => {
    this.hydrated = true;
    this.state = {
      ready: true,
      syncing: false,
      db,
      session,
      backend: "supabase",
      error,
    };
    for (const l of this.listeners) l();
  };

  setRemoteError = (error: string | null, syncing = false): void => {
    this.emit({ error, syncing });
  };
}

let singleton: DemoStore | null = null;

export function getDemoStore(): DemoStore {
  if (!singleton) singleton = new DemoStore();
  return singleton;
}

/** Pure helper used by tests / UI to resolve the active profile from state. */
export function activeProfile(state: StoreState): Profile | null {
  if (!state.db || !state.session) return null;
  return state.db.profiles.find((p) => p.id === state.session!.profileId) ?? null;
}
