import { describe, expect, it } from "vitest";
import {
  CANTEEN_ORDER_FLOW,
  PRINT_JOB_FLOW,
  canCancelCanteenOrder,
  canCancelPrintJob,
  isTerminalCanteenStatus,
  isTerminalPrintStatus,
  nextCanteenStatus,
  nextPrintStatus,
  printTotal,
  printUnitPrice,
} from "../modules";
import { PRINT_PRICE_BW_PER_PAGE, PRINT_PRICE_COLOR_PER_PAGE } from "../types";

describe("print pricing (MOD-01)", () => {
  it("uses fixed per-page rates", () => {
    expect(PRINT_PRICE_BW_PER_PAGE).toBe(2);
    expect(PRINT_PRICE_COLOR_PER_PAGE).toBe(10);
    expect(printUnitPrice("bw")).toBe(2);
    expect(printUnitPrice("color")).toBe(10);
  });

  it("computes total = pages × copies × unit price", () => {
    expect(printTotal(10, 1, "bw")).toBe(20);
    expect(printTotal(24, 1, "bw")).toBe(48);
    expect(printTotal(32, 2, "bw")).toBe(128);
    expect(printTotal(12, 1, "color")).toBe(120);
    expect(printTotal(3, 4, "color")).toBe(120);
    expect(printTotal(0, 5, "bw")).toBe(0);
    expect(printTotal(-3, 5, "bw")).toBe(0);
  });
});

describe("canteen order state machine (MOD-02)", () => {
  it("advances strictly placed → preparing → ready → completed", () => {
    expect(CANTEEN_ORDER_FLOW).toEqual(["placed", "preparing", "ready", "completed"]);
    expect(nextCanteenStatus("placed")).toBe("preparing");
    expect(nextCanteenStatus("preparing")).toBe("ready");
    expect(nextCanteenStatus("ready")).toBe("completed");
    expect(nextCanteenStatus("completed")).toBeNull();
    expect(nextCanteenStatus("cancelled")).toBeNull();
  });

  it("allows cancellation only while non-terminal", () => {
    expect(canCancelCanteenOrder("placed")).toBe(true);
    expect(canCancelCanteenOrder("preparing")).toBe(true);
    expect(canCancelCanteenOrder("ready")).toBe(true);
    expect(canCancelCanteenOrder("completed")).toBe(false);
    expect(canCancelCanteenOrder("cancelled")).toBe(false);
    expect(isTerminalCanteenStatus("completed")).toBe(true);
    expect(isTerminalCanteenStatus("cancelled")).toBe(true);
    expect(isTerminalCanteenStatus("placed")).toBe(false);
    expect(isTerminalCanteenStatus("preparing")).toBe(false);
    expect(isTerminalCanteenStatus("ready")).toBe(false);
  });
});

describe("print job state machine (MOD-03)", () => {
  it("advances strictly submitted → printing → ready → collected", () => {
    expect(PRINT_JOB_FLOW).toEqual(["submitted", "printing", "ready", "collected"]);
    expect(nextPrintStatus("submitted")).toBe("printing");
    expect(nextPrintStatus("printing")).toBe("ready");
    expect(nextPrintStatus("ready")).toBe("collected");
    expect(nextPrintStatus("collected")).toBeNull();
    expect(nextPrintStatus("cancelled")).toBeNull();
  });

  it("allows cancellation only while non-terminal", () => {
    expect(canCancelPrintJob("submitted")).toBe(true);
    expect(canCancelPrintJob("printing")).toBe(true);
    expect(canCancelPrintJob("ready")).toBe(true);
    expect(canCancelPrintJob("collected")).toBe(false);
    expect(canCancelPrintJob("cancelled")).toBe(false);
    expect(isTerminalPrintStatus("collected")).toBe(true);
    expect(isTerminalPrintStatus("cancelled")).toBe(true);
    expect(isTerminalPrintStatus("submitted")).toBe(false);
    expect(isTerminalPrintStatus("printing")).toBe(false);
    expect(isTerminalPrintStatus("ready")).toBe(false);
  });
});
