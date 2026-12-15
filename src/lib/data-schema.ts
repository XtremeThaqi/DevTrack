import { z } from "zod";
import { verificationKeyPattern } from "./verification";

const id = z.uuid();
const title = z
  .string()
  .trim()
  .min(1, "Enter a title.")
  .max(160, "Keep the title to 160 characters or fewer.");
const httpsUrl = "Enter a full link that starts with https://.";
const optionalUrl = z
  .union([
    z
      .url(httpsUrl)
      .startsWith("https://", httpsUrl)
      .max(500, "Keep the link to 500 characters or fewer."),
    z.literal(""),
  ])
  .nullable()
  .transform((value) => value || null);
const optionalDate = z
  .union([z.iso.date(), z.literal("")])
  .nullable()
  .transform((value) => value || null);
const optionalDateTime = z
  .union([z.iso.datetime({ offset: true }), z.literal("")])
  .nullable()
  .transform((value) => value || null);

// The app and database default. It is not an IANA name (Kosovo uses
// Europe/Belgrade), so the runtime would reject it; existing rows keep it.
const timeZoneAliases = new Set(["Europe/Pristina"]);

// True for time zone names the runtime knows, such as "Europe/Belgrade" or "UTC".
export function isTimeZone(value: string) {
  if (!value) return false;
  if (timeZoneAliases.has(value)) return true;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const resourceSchemas = {
  projects: z
    .object({
      name: z
        .string()
        .trim()
        .min(1, "Enter a project name.")
        .max(80, "Keep the project name to 80 characters or fewer."),
      description: z.string().max(300).default(""),
      stack: z.string().max(200).default(""),
      repository_url: optionalUrl.default(null),
      status: z
        .enum(["Unspecified", "Active", "Paused", "Completed"])
        .default("Unspecified"),
      start_date: optionalDate.default(null),
      deadline_at: optionalDateTime.default(null),
      pinned: z.boolean().default(false),
      archived_at: optionalDateTime.default(null),
    })
    .strict(),
  tasks: z
    .object({
      project_id: id,
      title,
      description: z.string().max(4000).default(""),
      column_name: z
        .enum(["Planned", "In Progress", "Blocked", "Verified", "Deferred"])
        .default("Planned"),
      // The column is a 32-bit integer; a board never needs more than this.
      sort_order: z.number().int().min(0).max(100_000).default(0),
      due_at: optionalDateTime.default(null),
      completed_at: optionalDateTime.default(null),
    })
    .strict(),
  milestones: z
    .object({
      project_id: id,
      title,
      description: z.string().max(4000).default(""),
      target_date: optionalDate.default(null),
      completed_at: optionalDateTime.default(null),
    })
    .strict(),
  development_logs: z
    .object({
      project_id: id,
      title,
      body: z.string().max(12000).default(""),
      occurred_on: optionalDate.default(null),
      evidence_state: z
        .enum(["implemented", "verified", "reviewed", "merged"])
        .nullable()
        .default(null),
      source_url: optionalUrl.default(null),
    })
    .strict(),
  project_documents: z
    .object({
      project_id: id,
      title,
      kind: z.enum(["note", "architecture", "api", "review"]).default("note"),
      body_markdown: z.string().max(100000).default(""),
      // Only the Tests & CI verification tag may be set by clients.
      source_key: z.string().regex(verificationKeyPattern).optional(),
    })
    .strict(),
  saved_reports: z
    .object({
      project_id: id,
      title,
      body_markdown: z
        .string()
        .max(100000)
        .refine((value) => value.trim().length > 0, "Write the report before saving."),
      source_note: z
        .string()
        .max(300)
        .default("User-authored from saved DevTrack records"),
    })
    .strict(),
  profiles: z.object({ display_name: z.string().max(80) }).strict(),
  user_preferences: z
    .object({
      density: z.enum(["compact", "comfortable"]),
      reduce_motion: z.boolean(),
      time_zone: z
        .string()
        .trim()
        .max(64)
        .refine(isTimeZone, "Enter a valid time zone, such as Europe/Pristina."),
    })
    .strict(),
} as const;

export type Resource = keyof typeof resourceSchemas;
export const resourceNames = Object.keys(resourceSchemas) as Resource[];
export const projectResources: Resource[] = [
  "tasks",
  "milestones",
  "development_logs",
  "project_documents",
  "saved_reports",
];
export function isResource(value: string): value is Resource {
  return Object.hasOwn(resourceSchemas, value);
}
export function validateRecord(
  resource: Resource,
  input: unknown,
  partial = false,
) {
  const schema = resourceSchemas[resource] as z.ZodObject<z.ZodRawShape>;
  if (!partial) return schema.safeParse(input);
  const parsed = schema.partial().safeParse(input);
  if (!parsed.success) return parsed;
  // Zod 4 still fills .default() values inside .partial(). An update must only
  // touch the fields the client sent, or it would reset the rest of the row.
  const sent = input as Record<string, unknown>;
  return {
    ...parsed,
    data: Object.fromEntries(
      Object.entries(parsed.data).filter(([key]) => Object.hasOwn(sent, key)),
    ),
  };
}
