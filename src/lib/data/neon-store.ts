import { DomainError, type ErrorCode } from "@/lib/domain/errors";
import type { ClientSession, DemoDb } from "@/lib/domain/types";
import { applyCommand, withOverdueSweep, type Command } from "./commands";
import type { DataStore, Listener, StoreState } from "./store";

const KNOWN_ERROR_CODES: readonly ErrorCode[] = [
  "FORBIDDEN",
  "INVALID_TRANSITION",
  "VERSION_CONFLICT",
  "DUPLICATE_ACTIVE_REQUEST",
  "VALIDATION",
  "NOT_FOUND",
  "NOT_AUTHENTICATED",
  "GEOFENCE_REQUIRED",
  "OUTSIDE_GEOFENCE",
  "LOW_ACCURACY",
  "STALE_LOCATION",
  "INVALID_LOCATION",
  "MANUAL_VERIFICATION_BLOCKED",
  "REASON_REQUIRED",
  "INTERNAL",
];

function errorFromPayload(payload: unknown, fallback: string): DomainError {
  const err = (payload as { error?: { code?: unknown; message?: unknown; field?: unknown } } | null)?.error;
  const rawCode = typeof err?.code === "string" ? err.code : "INTERNAL";
  const code = (KNOWN_ERROR_CODES as readonly string[]).includes(rawCode) ? (rawCode as ErrorCode) : "INTERNAL";
  const message = typeof err?.message === "string" && err.message.trim() ? err.message : fallback;
  const field = typeof err?.field === "string" && err.field ? err.field : undefined;
  return new DomainError(code, message, field);
}

async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
      headers: {
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new DomainError("INTERNAL", "Could not reach the server. Check your connection and try again.");
  }
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok || !(payload as { ok?: unknown } | null)?.ok) {
    throw errorFromPayload(
      payload,
      response.status === 401 ? "Please sign in to continue." : "Something went wrong. Please try again.",
    );
  }
  return payload as T;
}

interface StateResponse {
  ok: true;
  backend: "neon";
  demoData: true;
  profileId: string | null;
  role?: string;
  db: DemoDb | null;
  session: { profileId: string; signedInAt: string } | null;
}

interface CommandResponse {
  ok: true;
  backend: "neon";
  demoData: true;
  db: DemoDb;
}

interface QueueItem {
  command: Command;
  clientIds: Record<string, string>;
}

const NEON_SERVER_SNAPSHOT: StoreState = {
  ready: false,
  syncing: false,
  pending: 0,
  db: null,
  session: null,
  backend: "neon",
  error: null,
};

const ID_TABLES: { table: string; pick: (db: DemoDb) => { id: string }[] }[] = [
  { table: "exit_requests", pick: (db) => db.requests },
  { table: "hostels", pick: (db) => db.hostels },
  { table: "profiles", pick: (db) => db.profiles },
  { table: "wardens", pick: (db) => db.wardens },
  { table: "students", pick: (db) => db.students },
  { table: "correction_requests", pick: (db) => db.corrections },
  { table: "emergency_events", pick: (db) => db.emergencyEvents },
  { table: "institution_holidays", pick: (db) => db.holidays },
  { table: "hostel_announcements", pick: (db) => db.announcements },
  { table: "staff_members", pick: (db) => db.staff },
  { table: "canteen_menu_items", pick: (db) => db.canteenMenu },
  { table: "canteen_orders", pick: (db) => db.canteenOrders },
  { table: "print_jobs", pick: (db) => db.printJobs },
];

/** Newly created client UUIDs per DB table, sent for apply_client_id reconciliation. */
export function collectNewClientIds(before: DemoDb, after: DemoDb): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { table, pick } of ID_TABLES) {
    const known = new Set(pick(before).map((row) => row.id));
    const created = pick(after).find((row) => !known.has(row.id));
    if (created) out[table] = created.id;
  }
  return out;
}

/**
 * Neon-backed store with optimistic UI:
 *  - dispatch() applies the same pure reducer locally and returns immediately.
 *  - Commands are queued sequentially to POST /api/command (server authority).
 *  - When the queue drains, the authoritative RLS snapshot replaces local state.
 *  - Any server rejection clears the queue, reloads /api/state and surfaces the
 *    DomainError to the UI toast listener.
 */
export class NeonStore implements DataStore {
  readonly kind = "neon" as const;
  private state: StoreState = { ...NEON_SERVER_SNAPSHOT };
  private listeners = new Set<Listener>();
  private errorListeners = new Set<(error: DomainError) => void>();
  private hydrated = false;
  private queue: QueueItem[] = [];
  private draining = false;
  /** True from the moment sign-out starts until queued commands are persisted and logout completes. */
  private endingSession = false;
  private signOutTask: Promise<void> | null = null;
  private idleWaiters: Array<() => void> = [];

  getSnapshot = (): StoreState => this.state;
  getServerSnapshot = (): StoreState => NEON_SERVER_SNAPSHOT;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    if (!this.hydrated) {
      this.hydrated = true;
      void this.refreshInternal();
    }
    return () => {
      this.listeners.delete(listener);
    };
  };

  onError = (listener: (error: DomainError) => void): (() => void) => {
    this.errorListeners.add(listener);
    return () => {
      this.errorListeners.delete(listener);
    };
  };

  private emit(patch: Partial<StoreState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  private emitError(error: DomainError): void {
    for (const l of this.errorListeners) l(error);
  }

  private isIdle(): boolean {
    return !this.draining && this.queue.length === 0;
  }

  private notifyIdle(): void {
    if (!this.isIdle()) return;
    const waiters = this.idleWaiters;
    this.idleWaiters = [];
    for (const resolve of waiters) resolve();
  }

  /** Resolves when every queued command has been persisted (or the timeout elapses). */
  private waitForIdle(timeoutMs = 20_000): Promise<void> {
    if (this.isIdle()) return Promise.resolve();
    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      this.idleWaiters.push(finish);
      setTimeout(finish, timeoutMs);
    });
  }

  private applyState(response: StateResponse): void {
    if (!response.profileId || !response.db) {
      this.emit({
        ready: true,
        syncing: false,
        pending: 0,
        db: null,
        session: null,
        backend: "neon",
        error: null,
      });
      return;
    }
    const session: ClientSession = response.session ?? {
      profileId: response.profileId,
      signedInAt: new Date().toISOString(),
    };
    this.emit({
      ready: true,
      syncing: false,
      pending: 0,
      db: response.db,
      session,
      backend: "neon",
      error: null,
    });
  }

  private async refreshInternal(): Promise<void> {
    try {
      const response = await apiFetch<StateResponse>("/api/state", { method: "GET" });
      // Don't clobber optimistic commands that are still in flight.
      if (this.queue.length > 0 || this.draining) return;
      this.applyState(response);
    } catch (error) {
      const domain = error instanceof DomainError ? error : new DomainError("INTERNAL", "Could not load your data.");
      if (!this.state.ready) {
        this.emit({ ready: true, syncing: false, error: domain.message, backend: "neon" });
      }
      if (domain.code === "NOT_AUTHENTICATED") {
        this.queue = [];
        this.emit({ ready: true, syncing: false, pending: 0, db: null, session: null, backend: "neon", error: null });
      }
    }
  }

  /** Public refresh used by polling (monitor) and error recovery. Never throws. */
  refresh = async (): Promise<void> => {
    if (this.queue.length > 0 || this.draining) return;
    await this.refreshInternal();
  };

  poll = async (): Promise<void> => {
    if (this.queue.length > 0 || this.draining) return;
    try {
      const response = await apiFetch<StateResponse>("/api/state", { method: "GET" });
      if (this.queue.length > 0 || this.draining) return;
      this.applyState(response);
    } catch (error) {
      if (error instanceof DomainError && error.code === "NOT_AUTHENTICATED") {
        this.queue = [];
        this.emit({ ready: true, syncing: false, pending: 0, db: null, session: null, backend: "neon", error: null });
      }
    }
  };

  signInWithEmail = async (email: string, password: string): Promise<ClientSession> => {
    // If a previous sign-out is still flushing queued commands, let it finish
    // before switching the session cookie to a different account.
    if (this.signOutTask) await this.signOutTask;
    this.endingSession = false;
    const response = await apiFetch<StateResponse & { profileId: string; db: DemoDb }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    this.queue = [];
    this.draining = false;
    this.notifyIdle();
    const session: ClientSession = response.session ?? {
      profileId: response.profileId,
      signedInAt: new Date().toISOString(),
    };
    this.emit({
      ready: true,
      syncing: false,
      db: response.db,
      session,
      backend: "neon",
      error: null,
    });
    return session;
  };

  signOut = async (): Promise<void> => {
    if (this.signOutTask) return this.signOutTask;
    this.endingSession = true;
    // Drop the UI session immediately so route guards send the user to /login,
    // while any queued/in-flight commands still finish against the old cookie.
    this.emit({
      ready: true,
      syncing: false,
      db: null,
      session: null,
      backend: "neon",
      error: null,
      pending: this.queue.length,
    });
    const task = (async () => {
      try {
        await this.waitForIdle();
        this.queue = [];
        this.emit({ pending: 0 });
        try {
          await apiFetch("/api/auth/logout", { method: "POST" });
        } catch {
          // Cookie clearing on the client is best-effort; local state is already signed out.
        }
      } finally {
        this.endingSession = false;
        this.signOutTask = null;
      }
    })();
    this.signOutTask = task;
    await task;
  };

  reset = (): void => {
    // Neon data is shared and persistent; resetting from the browser is a no-op.
  };

  dispatch = (command: Command, now: Date = new Date()): DemoDb => {
    const db = this.state.db;
    if (!db) throw new DomainError("INTERNAL", "Data is not ready yet.");
    const profileId = this.state.session?.profileId ?? null;
    const next = applyCommand(db, profileId, command, now);
    const clientIds = collectNewClientIds(db, next);
    this.queue.push({ command, clientIds });
    this.emit({ db: next, pending: this.queue.length });
    void this.drain();
    return next;
  };

  private async recoverAfterFailure(error: DomainError): Promise<void> {
    this.queue = [];
    if (this.endingSession) {
      this.emit({ pending: 0 });
      this.notifyIdle();
      return;
    }
    this.emit({ pending: 0 });
    if (error.code === "NOT_AUTHENTICATED") {
      this.emit({ ready: true, syncing: false, pending: 0, db: null, session: null, backend: "neon", error: null });
      this.emitError(error);
      return;
    }
    // Reload the authoritative snapshot so rolled-back optimistic changes vanish.
    const before = this.state.db;
    try {
      const response = await apiFetch<StateResponse>("/api/state", { method: "GET" });
      this.applyState(response);
    } catch {
      if (before) this.emit({ db: before });
    }
    this.emitError(error);
  }

  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      while (this.queue.length > 0) {
        const item = this.queue[0];
        let response: CommandResponse;
        try {
          response = await apiFetch<CommandResponse>("/api/command", {
            method: "POST",
            body: JSON.stringify({ command: item.command, clientIds: item.clientIds }),
          });
        } catch (error) {
          const domain =
            error instanceof DomainError
              ? error
              : new DomainError("INTERNAL", "Something went wrong. Please try again.");
          // Mark draining false before recovery so refreshInternal is not skipped.
          this.draining = false;
          await this.recoverAfterFailure(domain);
          return;
        }
        // Success: this item is persisted. If the queue is now empty, adopt the
        // authoritative server snapshot (ids, audit rows, server timestamps).
        this.queue.shift();
        if (this.endingSession) {
          // Signing out: keep the UI signed out; just track remaining work.
          this.emit({ pending: this.queue.length });
        } else if (this.queue.length === 0 && response.db) {
          this.emit({ db: response.db, ready: true, syncing: false, error: null, pending: 0 });
        } else {
          this.emit({ pending: this.queue.length });
        }
      }
    } finally {
      this.draining = false;
      this.notifyIdle();
    }
  }

  sweepOverdue = (now: Date = new Date()): DemoDb | null => {
    const db = this.state.db;
    if (!db) return null;
    const next = withOverdueSweep(db, now);
    if (next === db) return db;
    return this.dispatch({ type: "system.sweepOverdue" }, now);
  };
}

let singleton: NeonStore | null = null;

export function getNeonStore(): NeonStore {
  if (!singleton) singleton = new NeonStore();
  return singleton;
}
