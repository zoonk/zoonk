import { CourseLevel } from "@zoonk/db/enums";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { LANGUAGE_FOCUSES } from "@zoonk/utils/language-focus";
import { logError } from "@zoonk/utils/logger";
import { z } from "zod";
import { examChoicePickSchema } from "../../exams/choices/exam-choice-contract";
import { LANGUAGE_ACTIVITY_TYPES } from "../../language/activities/language-activities";
import { challengeTeamSchema } from "../../library/challenges/challenge-team";
import { MINUTES_PER_DAY } from "../daily-minutes";
import { TOOL_CHOICES, TOOL_SYSTEMS } from "../plan-tools-contract";
import { planDeepeningSchema } from "./deepening-settings";
import { PACE_FAMILIES } from "./plan-pace";

const PLAN_PHASE_KINDS = [
  "learn",
  "foundations",
  "gaps",
  "practice",
  "finalStretch",
  "afterExam",
] as const;

export const PRACTICE_BIASES = ["moreExplanation", "balanced", "morePractice"] as const;
export const DIFFICULTY_BIASES = ["easier", "standard", "harder"] as const;
export const AREA_STARTS = ["pastBasics", "basics"] as const;
const PACE_SOURCES = ["own", "course", "typical"] as const;

export const WRITTEN_CADENCES = ["weekly", "biweekly", "finalWeeks"] as const;

export const BASE_CHOICES = ["deep", "essential", "quick", "skip"] as const;

export type BaseChoice = (typeof BASE_CHOICES)[number];
export type PlanPhaseKind = (typeof PLAN_PHASE_KINDS)[number];
export type PracticeBias = (typeof PRACTICE_BIASES)[number];
export type DifficultyBias = (typeof DIFFICULTY_BIASES)[number];
export type WrittenCadence = (typeof WRITTEN_CADENCES)[number];
export type PaceSource = (typeof PACE_SOURCES)[number];

const isoDateSchema = z.iso.date();

const graphPhaseSchema = z.object({
  later: z.literal(true).optional(),
  milestone: z.string().nullable().default(null),
  name: z.string(),
});

/** `weight` is the exam weight, 1 to 5, or null. */
const graphSkillSchema = z.object({
  area: z.string().nullable().default(null),
  courseIds: z.array(z.string()).optional(),
  deferredLessons: z.int().positive().optional(),
  domain: z
    .object({ estimate: z.int().positive(), name: z.string(), share: z.number().min(0).max(1) })
    .optional(),
  extra: z.boolean().optional(),
  /**
   * How this goal's own question needs the skill, for a goal that asks one bounded thing. It lives
   * on the plan, never on the shared skill or its lessons, which every learner reads alike.
   */
  goalConnection: z.string().optional(),
  lessons: z.int().min(1),
  name: z.string(),
  outcome: z.boolean().optional(),
  outlined: z.boolean().optional(),
  /** A language plan leaves it out because the learner's level already covers it. */
  pastLevel: z.boolean().optional(),
  phase: z.int().min(0),
  plannedLessons: z.int().min(0).optional(),
  skillId: z.string(),
  subject: z.string().optional(),
  /** The source's topic texts exactly, so the syllabus can tick each one; absent when unknown. */
  topics: z.array(z.string()).optional(),
  weight: z.number().nullable().default(null),
});

const optionSkillSchema = graphSkillSchema.extend({ after: z.string().nullable().default(null) });

export const planGraphSchema = z.object({
  courseOutline: z
    .object({
      courseId: z.string(),
      levels: z.array(z.enum(CourseLevel)),
      startChapterId: z.string().nullable(),
    })
    .optional(),
  editionCandidate: z.boolean().optional(),
  extraSkills: z.array(graphSkillSchema).optional(),
  optionSkills: z.array(optionSkillSchema).optional(),
  phases: z.array(graphPhaseSchema).default([]),
  skills: z.array(graphSkillSchema).default([]),
  /**
   * A language plan's lessons for bands its aim reaches that have no situations yet: counted in
   * the forecast, never placed. Only the planned graph has it, never the saved one.
   */
  unwrittenLessons: z.int().min(1).optional(),
});

const lessonRedoSchema = z.object({
  completedOn: isoDateSchema.optional(),
  from: isoDateSchema,
  id: z.string(),
  lessonId: z.string(),
  minutes: z.number().positive(),
  scheduledFor: isoDateSchema.optional(),
  status: z.enum(["pending", "done"]),
});

const lightWeekSchema = z.object({ endDate: isoDateSchema, startDate: isoDateSchema });

const movedEventSchema = z.object({ from: isoDateSchema, to: isoDateSchema });

const mockFundingSchema = z.object({
  contributions: z.array(z.object({ date: isoDateSchema, minutes: z.number().positive() })),
  date: isoDateSchema,
  day: z.number().int().nullable().optional(),
  fullLength: z.boolean().optional(),
  minutes: z.number().positive(),
});

const focusPartSchema = z.object({
  area: z.string(),
  name: z.string(),
  skillIds: z.array(z.string()).min(1),
});

export const toolChoiceSchema = z.object({
  choice: z.enum(TOOL_CHOICES),
  name: z.string(),
  setupSkillId: z.string().nullable().default(null),
  system: z.enum(TOOL_SYSTEMS).nullable().default(null),
});

const baseChoiceSchema = z.object({
  choice: z.enum(BASE_CHOICES).exclude(["essential"]),
  skillId: z.string(),
});

const scheduledAnswerSchema = z.object({
  minutes: z.number().positive(),
  pacing: z.enum(["estimated", "official", "personal", "practice"]).optional(),
  placement: z.boolean().optional(),
  taskKey: z.string(),
  title: z.string(),
  unit: z.literal("answer"),
});

const writingDaySchema = z.object({
  date: isoDateSchema,
  minutes: z.number().positive(),
  tasks: z.array(scheduledAnswerSchema),
  test: z.object({ day: z.number().nullable(), title: z.string() }).optional(),
});

/** `weekdayMinutes` is Sunday first, 0 for rest days; null gives every day the daily minutes. */
const planSettingsSchema = z.object({
  baseChoices: z.array(baseChoiceSchema).default([]),
  checkpointOverflow: z
    .array(z.object({ date: isoDateSchema, minutes: z.number().positive() }))
    .default([]),
  deepenings: z.array(planDeepeningSchema).optional(),
  difficultyBias: z.enum(DIFFICULTY_BIASES).default("standard"),
  examChoices: z.array(examChoicePickSchema).default([]),
  examSubjects: z.array(z.string()).default([]),
  extras: z.array(z.string()).optional(),
  focusAreas: z.array(z.string()).default([]),
  focusParts: z.array(focusPartSchema).default([]),
  fullCourse: z.boolean().default(false),
  lessonRedos: z.array(lessonRedoSchema).optional(),
  lightWeeks: z.array(lightWeekSchema).default([]),
  mockFunding: z.array(mockFundingSchema).default([]),
  /**
   * The latest finished mock the plan has re-planned for: `applied` when its order follows that
   * mock's misses, false when the re-plan would have cost coverage or phase dates. Absent until a
   * mock finishes, so plans saved before keep their inputs key.
   */
  mockReplan: z.object({ applied: z.boolean(), mockId: z.string() }).optional(),
  mockSchedule: z
    .array(
      z.object({
        from: isoDateSchema,
        fullLength: z.boolean(),
        minutes: z.number().positive(),
        to: isoDateSchema.nullable(),
      }),
    )
    .optional(),
  movedEvents: z.array(movedEventSchema).default([]),
  noticeDate: isoDateSchema.nullable().default(null),
  pace: z
    .object({
      factor: z.number().positive(),
      family: z.enum(PACE_FAMILIES).optional(),
      source: z.enum(PACE_SOURCES),
    })
    .nullable()
    .default(null),
  pastBasicsAreas: z.array(z.string()).default([]),
  practiceBias: z.enum(PRACTICE_BIASES).default("balanced"),
  reducedAreas: z.array(z.string()).default([]),
  shortMockMinutes: z.number().positive().nullable().default(null),
  skippedActivities: z.array(z.enum(LANGUAGE_ACTIVITY_TYPES)).default([]),
  skippedAreas: z.array(z.string()).default([]),
  startDate: isoDateSchema.nullable().default(null),
  /**
   * A language plan studies only the situations up to its aim's band. Plans laid out before that
   * rule keep every band until the learner moves their aim. Absent unless set, so those plans keep
   * the settings, and so the inputs key, they were saved with.
   */
  stopsAtAim: z.boolean().optional(),
  team: challengeTeamSchema.nullable().default(null),
  tools: z.array(toolChoiceSchema).default([]),
  weekdayMinutes: z
    .array(z.int().min(0).max(MINUTES_PER_DAY))
    .length(DAYS_PER_WEEK)
    .nullable()
    .default(null),
  writingSchedule: z.array(writingDaySchema).optional(),
  writtenCadence: z.enum(WRITTEN_CADENCES).default("weekly"),
  writtenSkillIds: z.array(z.string()).optional(),
});

const planPhaseSchema = z.object({
  /** Its challenge has no room before the date; a phase with nothing to study has none at all. */
  challengeLeftOut: z.boolean().optional(),
  endDate: isoDateSchema.nullable().default(null),
  kind: z.enum(PLAN_PHASE_KINDS).default("learn"),
  later: z.literal(true).optional(),
  milestone: z.string().nullable().default(null),
  minutes: z.number().min(0).default(0),
  name: z.string().default(""),
  startDate: isoDateSchema.nullable().default(null),
});

export type PlanGraph = z.infer<typeof planGraphSchema>;
export type PlanGraphSkill = PlanGraph["skills"][number];
export type PlanOptionSkill = NonNullable<PlanGraph["optionSkills"]>[number];
export type PlanSettings = z.infer<typeof planSettingsSchema>;
export type PlanPhase = z.infer<typeof planPhaseSchema>;
export type LessonRedo = z.infer<typeof lessonRedoSchema>;
export type LightWeek = z.infer<typeof lightWeekSchema>;
export type MovedEvent = z.infer<typeof movedEventSchema>;
export type FocusPart = z.infer<typeof focusPartSchema>;
export type PlanToolChoice = z.infer<typeof toolChoiceSchema>;
export type StoredBaseChoice = z.infer<typeof baseChoiceSchema>;

export const planStateSchema = z.object({
  goal: z.object({
    /** A language goal's aim (its `targetScore`); absent from snapshots saved before it was kept. */
    aim: z.string().nullable().optional(),
    dailyMinutes: z.int(),
    /**
     * A language goal's focus; null for a goal that can't have one, absent from snapshots saved
     * before it was kept.
     */
    languageFocus: z.enum(LANGUAGE_FOCUSES).nullable().optional(),
    targetDate: isoDateSchema.nullable(),
  }),
  graph: planGraphSchema,
  settings: planSettingsSchema,
});

export type PlanState = z.infer<typeof planStateSchema>;

type Issues = readonly z.core.$ZodIssue[];

const fieldsSchema = z.record(z.string(), z.unknown());

function withoutEntries({ issues, list }: { issues: Issues; list: unknown[] }): unknown[] {
  const invalid = new Set(issues.map((issue) => issue.path[0]));
  return list.filter((_, index) => !invalid.has(index));
}

function withoutInvalidEntries({ issues, value }: { issues: Issues; value: unknown }): unknown {
  if (Array.isArray(value)) {
    return withoutEntries({ issues, list: value });
  }

  const fields = fieldsSchema.safeParse(value).data;

  if (!fields) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(fields).map(([key, field]) => {
      const own = issues.flatMap((issue) =>
        issue.path[0] === key ? [{ ...issue, path: issue.path.slice(1) }] : [],
      );

      return [
        key,
        Array.isArray(field) && own.length > 0
          ? withoutEntries({ issues: own, list: field })
          : field,
      ];
    }),
  );
}

function withoutInvalidFields({ issues, value }: { issues: Issues; value: unknown }): unknown {
  const invalid = new Set(issues.map((issue) => issue.path[0]));
  const fields = fieldsSchema.safeParse(value).data ?? {};
  return Object.fromEntries(Object.entries(fields).filter(([key]) => !invalid.has(key)));
}

/** A saved value that no longer parses loses only its invalid entries or fields, never the rest. */
function parseKeepingValid<T>({
  fallback,
  name,
  schema,
  value,
}: {
  fallback: T;
  name: string;
  schema: z.ZodType<T>;
  value: unknown;
}): T {
  if (value === null || value === undefined) {
    return fallback;
  }

  const parsed = schema.safeParse(value);

  if (parsed.success) {
    return parsed.data;
  }

  logError(`Saved plan ${name} has invalid values; only the valid ones are read.`, parsed.error);

  const pruned = withoutInvalidEntries({ issues: parsed.error.issues, value });
  const retried = schema.safeParse(pruned);

  if (retried.success) {
    return retried.data;
  }

  const kept = schema.safeParse(
    withoutInvalidFields({ issues: retried.error.issues, value: pruned }),
  );

  return kept.success ? kept.data : fallback;
}

export function parsePlanGraph(value: unknown): PlanGraph {
  return parseKeepingValid({
    fallback: { phases: [], skills: [] },
    name: "graph",
    schema: planGraphSchema,
    value,
  });
}

export function parsePlanSettings(value: unknown): PlanSettings {
  return parseKeepingValid({
    fallback: planSettingsSchema.parse({}),
    name: "settings",
    schema: planSettingsSchema,
    value,
  });
}

export function parsePlanPhases(value: unknown): PlanPhase[] {
  return parseKeepingValid({
    fallback: [],
    name: "phases",
    schema: z.array(planPhaseSchema),
    value,
  });
}
