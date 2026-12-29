import { z } from "zod";

const emptyToUndefined = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);

const optionalText = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const optionalUuid = (label: string) =>
  z.preprocess(emptyToUndefined, z.string().uuid(`A valid ${label} is required`).optional());

const optionalEnum = <T extends [string, ...string[]]>(values: T, label: string) =>
  z.preprocess(emptyToUndefined, z.enum(values, { error: `Unknown ${label}` }).optional());

const optionalTimestamp = (label: string) =>
  z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .refine((value) => !Number.isNaN(Date.parse(value)), `${label} must be an ISO-8601 timestamp`)
      .optional(),
  );

const pagination = {
  limit: z.coerce.number().int("limit must be an integer").min(1, "limit must be between 1 and 500").max(500, "limit must be between 1 and 500").default(100),
  offset: z.coerce.number().int("offset must be an integer").min(0, "offset must be 0 or greater").default(0),
};

export const integrationStudentsQuerySchema = z.object({
  q: optionalText(120),
  hostelId: optionalUuid("hostelId"),
  status: optionalEnum(["active", "inactive"] as ["active", "inactive"], "student status"),
  ...pagination,
});
export type IntegrationStudentsQuery = z.infer<typeof integrationStudentsQuerySchema>;

const REQUEST_STATES = [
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

export const integrationRequestsQuerySchema = z
  .object({
    state: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .transform((value) => value.toUpperCase())
        .pipe(z.enum(REQUEST_STATES, { error: "Unknown request state" }))
        .optional(),
    ),
    hostelId: optionalUuid("hostelId"),
    from: optionalTimestamp("from"),
    to: optionalTimestamp("to"),
    ...pagination,
  })
  .superRefine((value, ctx) => {
    if (value.from && value.to && Date.parse(value.from) > Date.parse(value.to)) {
      ctx.addIssue({ code: "custom", path: ["from"], message: "from must be before or equal to to" });
    }
  });
export type IntegrationRequestsQuery = z.infer<typeof integrationRequestsQuerySchema>;

/** Converts URLSearchParams into a plain object, dropping empty values. */
export function searchParamsToObject(url: URL): Record<string, string> {
  const result: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    if (value.trim() !== "") result[key] = value;
  });
  return result;
}
