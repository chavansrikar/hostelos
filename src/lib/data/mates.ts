import { searchMates, type GroupMate } from "@/lib/domain/group";
import type { DemoDb } from "@/lib/domain/types";

export type { GroupMate };

/** True when the app is wired to the Neon backend (client-side env flag). */
export function isNeonBackend(): boolean {
  return process.env.NEXT_PUBLIC_DATA_BACKEND === "neon";
}

/** Demo-mode mate search (same rules as the SQL `search_exit_request_mates` RPC). */
export function searchDemoMates(db: DemoDb, studentId: string, query: string): GroupMate[] {
  return searchMates(db, studentId, query);
}

export interface MatesResponse {
  mates: GroupMate[];
}

function parseMatesPayload(payload: unknown): MatesResponse {
  if (!payload || typeof payload !== "object") return { mates: [] };
  const record = payload as { mates?: unknown };
  if (!Array.isArray(record.mates)) return { mates: [] };
  const mates: GroupMate[] = [];
  for (const raw of record.mates) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    if (typeof row.id !== "string" || !row.id) continue;
    mates.push({
      id: row.id,
      fullName: typeof row.fullName === "string" ? row.fullName : "",
      rollNo: typeof row.rollNo === "string" ? row.rollNo : "",
      roomNumber: typeof row.roomNumber === "string" ? row.roomNumber : "",
    });
  }
  return { mates };
}

/**
 * Neon-mode mate search. Calls the session-authenticated
 * `/api/exit-requests/mates` route which executes `search_exit_request_mates`.
 */
export async function fetchGroupMates(query: string, signal?: AbortSignal): Promise<GroupMate[]> {
  const trimmed = query.trim().slice(0, 100);
  const response = await fetch(`/api/exit-requests/mates?q=${encodeURIComponent(trimmed)}`, {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  const payload = (await response.json().catch(() => null)) as
    | { ok?: boolean; mates?: unknown; error?: { message?: string } }
    | null;
  if (!response.ok || !payload?.ok) {
    throw new Error(payload?.error?.message ?? "Could not load students.");
  }
  return parseMatesPayload(payload).mates;
}
