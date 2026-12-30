import type {
  CanteenOrderStatus,
  PrintColorMode,
  PrintJobStatus,
} from "./types";
import { PRINT_PRICE_BW_PER_PAGE, PRINT_PRICE_COLOR_PER_PAGE } from "./types";

/** Per-page print price in integer rupees. */
export function printUnitPrice(colorMode: PrintColorMode): number {
  return colorMode === "color" ? PRINT_PRICE_COLOR_PER_PAGE : PRINT_PRICE_BW_PER_PAGE;
}

/** total = pages × copies × unit price (pages/sides are not multiplied separately). */
export function printTotal(pages: number, copies: number, colorMode: PrintColorMode): number {
  return Math.max(0, Math.round(pages)) * Math.max(0, Math.round(copies)) * printUnitPrice(colorMode);
}

export const CANTEEN_ORDER_FLOW: readonly CanteenOrderStatus[] = [
  "placed",
  "preparing",
  "ready",
  "completed",
];

export function nextCanteenStatus(status: CanteenOrderStatus): CanteenOrderStatus | null {
  const index = CANTEEN_ORDER_FLOW.indexOf(status);
  if (index < 0 || index >= CANTEEN_ORDER_FLOW.length - 1) return null;
  return CANTEEN_ORDER_FLOW[index + 1];
}

export function canCancelCanteenOrder(status: CanteenOrderStatus): boolean {
  return status === "placed" || status === "preparing" || status === "ready";
}

export function isTerminalCanteenStatus(status: CanteenOrderStatus): boolean {
  return status === "completed" || status === "cancelled";
}

export const PRINT_JOB_FLOW: readonly PrintJobStatus[] = [
  "submitted",
  "printing",
  "ready",
  "collected",
];

export function nextPrintStatus(status: PrintJobStatus): PrintJobStatus | null {
  const index = PRINT_JOB_FLOW.indexOf(status);
  if (index < 0 || index >= PRINT_JOB_FLOW.length - 1) return null;
  return PRINT_JOB_FLOW[index + 1];
}

export function canCancelPrintJob(status: PrintJobStatus): boolean {
  return status === "submitted" || status === "printing" || status === "ready";
}

export function isTerminalPrintStatus(status: PrintJobStatus): boolean {
  return status === "collected" || status === "cancelled";
}
