import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { SCHOOL_AREAS, type SchoolArea } from "../access/areas";
import { AI_HELP, schoolChangesSchema } from "../places/place-schema";

const areas = Object.keys(SCHOOL_AREAS).filter((area): area is SchoolArea => area in SCHOOL_AREAS);

export const roleAccessSchema = z.partialRecord(z.enum(areas), z.enum(["see", "change"]));

const roleSchema = z.strictObject({
  access: roleAccessSchema,
  name: z.string().min(1).optional().describe("Only for a role the school made"),
  reach: z
    .enum(["classes", "school", "students"])
    .optional()
    .describe("What it's given for. Only for a role the school made"),
});

/**
 * `plansAndTests` and `questions` hold nothing about a student, and `messages` are what a school and a family write to each
 * other, translated with every name taken out. The rest read, or listen to, what a student did.
 */
export const AI_TOOLS = [
  "comments",
  "handwriting",
  "messages",
  "plansAndTests",
  "questions",
  "readAloud",
  "writing",
] as const;
export type AiTool = (typeof AI_TOOLS)[number];

export const MIN_HELPER_MINUTES = 2;
export const MAX_HELPER_MINUTES = 60;

/** From the end of classes to early evening, so families, who come later, never hear at night. */
const CALM_TIME = /^1[5-9]:00$/u;

/** What a school decided for itself. What's missing is the place's, or off. */
export const schoolSettingsSchema = z.strictObject({
  ai: z
    .record(z.string(), z.enum(AI_HELP))
    .default({})
    .describe("How much a student may get from AI, by grade. A grade that isn't here gets none"),
  aiTools: z
    .partialRecord(z.enum(AI_TOOLS), z.boolean())
    .default({})
    .describe("What a teacher may ask AI to do. Missing, it's off when it reads about a student"),
  calmTime: z
    .string()
    .regex(CALM_TIME)
    .default("17:00")
    .describe("When shared marks reach students, by the school's clock. Families see them later"),
  firstYear: z
    .int()
    .optional()
    .describe("The calendar year its first one begins in, when somebody typed its dates"),
  helperMinutes: z
    .int()
    .min(MIN_HELPER_MINUTES)
    .max(MAX_HELPER_MINUTES)
    .default(10)
    .describe("How long the first has to answer before the next one is told"),
  helperPlaces: z
    .record(z.string(), z.string())
    .default({})
    .describe("Where to find each of `helpers`, such as a room"),
  helpers: z
    .array(uuidSchema())
    .default([])
    .describe("Who answers when a student asks for someone, the first one first"),
  noteKinds: z
    .array(
      z.strictObject({
        isSerious: z.boolean().describe("Also told to the first of `helpers`"),
        key: z.string().min(1),
        name: z.string().trim().min(1).optional().describe("Only for one the school wrote"),
      }),
    )
    .default([])
    .describe("What a quick note can say, good things first. Empty takes the usual ones"),
  picturesUpTo: z
    .string()
    .nullable()
    .optional()
    .describe(
      "The last grade that signs in with pictures. Missing, it's worked out from their age",
    ),
  place: schoolChangesSchema.default({}),
  quietHours: z
    .strictObject({ from: z.iso.time({ precision: -1 }), to: z.iso.time({ precision: -1 }) })
    .default({ from: "20:00", to: "07:00" })
    .describe(
      "When no message goes out, by the school's clock, except about a child who isn't there",
    ),
  readsPlans: z
    .boolean()
    .default(false)
    .describe("Whether someone reads a teacher's plans before class"),
  roles: z.record(z.string(), roleSchema).default({}),
  toolsOff: z.array(z.string()).default([]),
});
export type SchoolSettings = z.output<typeof schoolSettingsSchema>;

export function readSchoolSettings(stored: unknown): SchoolSettings {
  return schoolSettingsSchema.parse(stored);
}
