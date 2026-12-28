import { describe, expect, it } from "vitest";
import {
  ACTIVE_STATES,
  OUTSIDE_STATES,
  REQUEST_STATES,
  TERMINAL_STATES,
  TRANSITIONS,
  availableActions,
  canTransition,
  isActiveState,
  isOutsideState,
  isTerminalState,
  nextState,
  type ExitRequestState,
  type WorkflowAction,
} from "../workflow";

const S = (state: ExitRequestState, action: WorkflowAction) => canTransition(state, action);

describe("workflow state machine (WF-01..WF-18)", () => {
  it("WF-01 DRAFT + submit → PENDING", () => {
    expect(nextState("DRAFT", "submit")).toBe("PENDING");
  });

  it("WF-02 PENDING + approve/reject/clarify", () => {
    expect(nextState("PENDING", "approve")).toBe("APPROVED");
    expect(nextState("PENDING", "reject")).toBe("REJECTED");
    expect(nextState("PENDING", "clarify")).toBe("NEEDS_CLARIFICATION");
  });

  it("WF-03 NEEDS_CLARIFICATION + resubmit → PENDING", () => {
    expect(nextState("NEEDS_CLARIFICATION", "resubmit")).toBe("PENDING");
  });

  it("WF-04 APPROVED + verify_exit → EXIT_VERIFIED", () => {
    expect(nextState("APPROVED", "verify_exit")).toBe("EXIT_VERIFIED");
  });

  it("WF-05 APPROVED + confirm_return → rejected (approval is not departure)", () => {
    expect(S("APPROVED", "confirm_return")).toBe(false);
    expect(S("APPROVED", "verify_return")).toBe(false);
  });

  it("WF-06 EXIT_VERIFIED + confirm_return → RETURN_PENDING", () => {
    expect(nextState("EXIT_VERIFIED", "confirm_return")).toBe("RETURN_PENDING");
  });

  it("WF-07 EXIT_VERIFIED + verify_return (direct) → RETURNED", () => {
    expect(nextState("EXIT_VERIFIED", "verify_return")).toBe("RETURNED");
  });

  it("WF-08 OVERDUE + confirm_return → RETURN_PENDING", () => {
    expect(nextState("OVERDUE", "confirm_return")).toBe("RETURN_PENDING");
  });

  it("WF-09 OVERDUE + verify_return → RETURNED", () => {
    expect(nextState("OVERDUE", "verify_return")).toBe("RETURNED");
  });

  it("WF-10 RETURN_PENDING + verify_return → RETURNED", () => {
    expect(nextState("RETURN_PENDING", "verify_return")).toBe("RETURNED");
  });

  it("WF-11 terminal states reject every action", () => {
    for (const state of ["RETURNED", "REJECTED", "CANCELLED"] as const) {
      for (const action of Object.keys(TRANSITIONS) as WorkflowAction[]) {
        expect(S(state, action)).toBe(false);
      }
    }
  });

  it("WF-12 DRAFT/PENDING/NEEDS_CLARIFICATION/APPROVED + cancel → CANCELLED", () => {
    for (const state of ["DRAFT", "PENDING", "NEEDS_CLARIFICATION", "APPROVED"] as const) {
      expect(nextState(state, "cancel")).toBe("CANCELLED");
    }
  });

  it("WF-13 EXIT_VERIFIED/OVERDUE/RETURN_PENDING/RETURNED + cancel rejected", () => {
    for (const state of ["EXIT_VERIFIED", "OVERDUE", "RETURN_PENDING", "RETURNED"] as const) {
      expect(S(state, "cancel")).toBe(false);
    }
  });

  it("WF-14 APPROVED + reject rejected", () => {
    expect(S("APPROVED", "reject")).toBe(false);
    expect(S("PENDING", "verify_exit")).toBe(false);
  });

  it("WF-15 sweep_overdue only from EXIT_VERIFIED", () => {
    expect(nextState("EXIT_VERIFIED", "sweep_overdue")).toBe("OVERDUE");
    for (const state of REQUEST_STATES.filter((s) => s !== "EXIT_VERIFIED")) {
      expect(S(state, "sweep_overdue")).toBe(false);
    }
  });

  it("WF-16 exhaustive state × action matrix matches the canonical table", () => {
    const allowed: Record<WorkflowAction, ExitRequestState[]> = {
      submit: ["DRAFT"],
      approve: ["PENDING"],
      reject: ["PENDING"],
      clarify: ["PENDING"],
      resubmit: ["NEEDS_CLARIFICATION"],
      cancel: ["DRAFT", "PENDING", "NEEDS_CLARIFICATION", "APPROVED"],
      verify_exit: ["APPROVED"],
      confirm_return: ["EXIT_VERIFIED", "OVERDUE"],
      verify_return: ["RETURN_PENDING", "EXIT_VERIFIED", "OVERDUE"],
      sweep_overdue: ["EXIT_VERIFIED"],
    };
    for (const state of REQUEST_STATES) {
      for (const action of Object.keys(TRANSITIONS) as WorkflowAction[]) {
        expect(S(state, action), `${state} + ${action}`).toBe(allowed[action].includes(state));
      }
      const expectedActions = (Object.keys(allowed) as WorkflowAction[]).filter((a) =>
        allowed[a].includes(state),
      );
      expect(availableActions(state).sort()).toEqual(expectedActions.sort());
    }
  });

  it("WF-17 active / terminal / outside sets are exact", () => {
    expect([...ACTIVE_STATES].sort()).toEqual(
      ["APPROVED", "DRAFT", "EXIT_VERIFIED", "NEEDS_CLARIFICATION", "OVERDUE", "PENDING", "RETURN_PENDING"].sort(),
    );
    expect([...TERMINAL_STATES].sort()).toEqual(["CANCELLED", "REJECTED", "RETURNED"]);
    expect([...OUTSIDE_STATES].sort()).toEqual(["EXIT_VERIFIED", "OVERDUE", "RETURN_PENDING"]);
    expect(ACTIVE_STATES.length + TERMINAL_STATES.length).toBe(REQUEST_STATES.length);
    for (const state of REQUEST_STATES) {
      if (TERMINAL_STATES.includes(state as (typeof TERMINAL_STATES)[number])) {
        expect(isTerminalState(state)).toBe(true);
        expect(isActiveState(state)).toBe(false);
      } else {
        expect(isActiveState(state)).toBe(true);
        expect(isTerminalState(state)).toBe(false);
      }
    }
    expect(isOutsideState("RETURN_PENDING")).toBe(true);
    expect(isOutsideState("APPROVED")).toBe(false);
  });

  it("WF-18 role allowed for each action", () => {
    expect(TRANSITIONS.approve.actor).toBe("warden");
    expect(TRANSITIONS.reject.actor).toBe("warden");
    expect(TRANSITIONS.clarify.actor).toBe("warden");
    expect(TRANSITIONS.verify_exit.actor).toBe("warden");
    expect(TRANSITIONS.verify_return.actor).toBe("warden");
    expect(TRANSITIONS.submit.actor).toBe("student");
    expect(TRANSITIONS.resubmit.actor).toBe("student");
    expect(TRANSITIONS.cancel.actor).toBe("student");
    expect(TRANSITIONS.confirm_return.actor).toBe("student");
    expect(TRANSITIONS.sweep_overdue.actor).toBe("system");
  });
});
