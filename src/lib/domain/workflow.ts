/**
 * Canonical exit-request state machine.
 * Mirrored in PostgreSQL security-definer RPCs (supabase/migrations/0002_functions.sql).
 *
 *   DRAFT ──submit──► PENDING ──approve──► APPROVED ──verify_exit──► EXIT_VERIFIED
 *                       │  ▲                   │                          │  │
 *              clarify  │  │ resubmit          │ cancel        confirm_return  │ sweep_overdue (system)
 *                       ▼  │                   ▼                          ▼  ▼
 *              NEEDS_CLARIFICATION         CANCELLED               RETURN_PENDING  OVERDUE
 *                       │                                                 │          │
 *                    cancel/reject                                 verify_return ◄─┘
 *                       ▼                                                 ▼
 *                 REJECTED / CANCELLED                                 RETURNED (terminal)
 *
 * Separation of duties:
 *  - Approval is NOT physical departure. Only `verify_exit` (warden) enters EXIT_VERIFIED.
 *  - A student's `confirm_return` is NOT a verified return. Only `verify_return` (warden) enters RETURNED.
 */

export const REQUEST_STATES = [
  "DRAFT",
  "PENDING",
  "NEEDS_CLARIFICATION",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
  "EXIT_VERIFIED",
  "RETURN_PENDING",
  "RETURNED",
  "OVERDUE",
] as const;

export type ExitRequestState = (typeof REQUEST_STATES)[number];

export const ACTIVE_STATES = [
  "DRAFT",
  "PENDING",
  "NEEDS_CLARIFICATION",
  "APPROVED",
  "EXIT_VERIFIED",
  "RETURN_PENDING",
  "OVERDUE",
] as const satisfies readonly ExitRequestState[];

export const TERMINAL_STATES = [
  "REJECTED",
  "CANCELLED",
  "RETURNED",
] as const satisfies readonly ExitRequestState[];

/** Requests whose student is currently considered outside the hostel. */
export const OUTSIDE_STATES = [
  "EXIT_VERIFIED",
  "OVERDUE",
  "RETURN_PENDING",
] as const satisfies readonly ExitRequestState[];

export type WorkflowAction =
  | "submit"
  | "approve"
  | "reject"
  | "clarify"
  | "resubmit"
  | "cancel"
  | "verify_exit"
  | "confirm_return"
  | "verify_return"
  | "sweep_overdue";

export interface TransitionRule {
  from: readonly ExitRequestState[];
  to: ExitRequestState;
  /** Role that performs the action. `system` runs on a schedule. */
  actor: "student" | "warden" | "system";
}

export const TRANSITIONS: Record<WorkflowAction, TransitionRule> = {
  submit: { from: ["DRAFT"], to: "PENDING", actor: "student" },
  approve: { from: ["PENDING"], to: "APPROVED", actor: "warden" },
  reject: { from: ["PENDING"], to: "REJECTED", actor: "warden" },
  clarify: { from: ["PENDING"], to: "NEEDS_CLARIFICATION", actor: "warden" },
  resubmit: { from: ["NEEDS_CLARIFICATION"], to: "PENDING", actor: "student" },
  cancel: {
    from: ["DRAFT", "PENDING", "NEEDS_CLARIFICATION", "APPROVED"],
    to: "CANCELLED",
    actor: "student",
  },
  verify_exit: { from: ["APPROVED"], to: "EXIT_VERIFIED", actor: "warden" },
  confirm_return: {
    from: ["EXIT_VERIFIED", "OVERDUE"],
    to: "RETURN_PENDING",
    actor: "student",
  },
  verify_return: {
    from: ["RETURN_PENDING", "EXIT_VERIFIED", "OVERDUE"],
    to: "RETURNED",
    actor: "warden",
  },
  sweep_overdue: { from: ["EXIT_VERIFIED"], to: "OVERDUE", actor: "system" },
};

export function canTransition(state: ExitRequestState, action: WorkflowAction): boolean {
  return TRANSITIONS[action].from.includes(state);
}

export function nextState(state: ExitRequestState, action: WorkflowAction): ExitRequestState | null {
  return canTransition(state, action) ? TRANSITIONS[action].to : null;
}

export function isActiveState(state: ExitRequestState): boolean {
  return (ACTIVE_STATES as readonly string[]).includes(state);
}

export function isTerminalState(state: ExitRequestState): boolean {
  return (TERMINAL_STATES as readonly string[]).includes(state);
}

export function isOutsideState(state: ExitRequestState): boolean {
  return (OUTSIDE_STATES as readonly string[]).includes(state);
}

/** Valid actions a given role could ever perform on a request in `state`. */
export function availableActions(state: ExitRequestState): WorkflowAction[] {
  return (Object.keys(TRANSITIONS) as WorkflowAction[]).filter((action) =>
    canTransition(state, action),
  );
}

export const STATE_TONE: Record<ExitRequestState, "neutral" | "info" | "success" | "warning" | "danger" | "brand" | "violet"> = {
  DRAFT: "neutral",
  PENDING: "warning",
  NEEDS_CLARIFICATION: "warning",
  APPROVED: "info",
  REJECTED: "danger",
  CANCELLED: "neutral",
  EXIT_VERIFIED: "info",
  RETURN_PENDING: "warning",
  RETURNED: "success",
  OVERDUE: "danger",
};

/** Human-readable English labels (translated labels live in src/i18n). */
export const STATE_LABELS: Record<ExitRequestState, string> = {
  DRAFT: "Draft",
  PENDING: "Waiting for warden approval",
  NEEDS_CLARIFICATION: "Warden asked a question",
  APPROVED: "Approved — not yet left",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  EXIT_VERIFIED: "Outside hostel",
  RETURN_PENDING: "Returned — waiting for warden to confirm",
  RETURNED: "Returned and verified",
  OVERDUE: "Late — return overdue",
};
