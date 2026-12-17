import { CourseLevel } from "@zoonk/db/enums";
import { LANGUAGE_FOCUSES } from "@zoonk/utils/language-focus";
import { reportFailure } from "@zoonk/utils/logger";
import { z } from "zod";
import { examChoicePickSchema } from "../../exams/choices/exam-choice-contract";
import { LANGUAGE_ACTIVITY_TYPES } from "../../language/activities/language-activities";
import { challengeTeamSchema } from "../../library/challenges/challenge-team";
import { TOOL_CHOICES, TOOL_SYSTEMS } from "../plan-tools-contract";
import { planDeepeningSchema } from "./deepening-settings";

const PLAN_PHASE_KINDS = [
  "learn",
  "foundations",
  "gaps",
  "practice",
  "finalStretch",
  "afterExam",
] as const;

/** How much practice closes a set: none, every second set, every set, or every set at ten questions. */
export const PRACTICE_AMOUNTS = ["off", "less", "usual", "more"] as const;
export const MOCK_CADENCES = ["usual", "weekly", "off"] as const;
export const DIFFICULTY_BIASES = ["easier", "standard", "harder"] as const;
export const AREA_STARTS = ["pastBasics", "basics"] as const;
export const WRITTEN_CADENCES = ["weekly", "biweekly", "finalWeeks"] as const;

export const BASE_CHOICES = ["deep", "essential", "quick", "skip"] as const;

export type BaseChoice = (typeof BASE_CHOICES)[number];
export type PracticeAmount = (typeof PRACTICE_AMOUNTS)[number];
export type MockCadence = (typeof MOCK_CADENCES)[number];
export type DifficultyBias = (typeof DIFFICULTY_BIASES)[number];
export type WrittenCadence = (typeof WRITTEN_CADENCES)[number];
const isoDateSchema = z.iso.date();

const graphPhaseSchema = z.object({
  milestone: z.string().nullable().default(null),
  name: z.string(),
});

/** `weight` is the exam weight, 1 to 5, or null. */
const graphSkillSchema = z.object({
  area: z.string().nullable().default(null),
  courseIds: z.array(z.string()).optional(),
  domain: z
    .object({ estimate: z.int().positive(), name: z.string(), share: z.number().min(0).max(1) })
    .optional(),
  extra: z.boolean().optional(),
  /**
   * How this goal's own question needs the skill, for a goal that asks one bounded thing. It lives
   * on the plan, never on the shared skill or its lessons, which every learner reads alike.
   */
  goalConnection: z.string().optional(),
  /**
   * The lessons the skill graph gives a language situation, kept when the plan shrinks it to the
   * learner's hours, so a later higher aim or lower level sizes it from the graph again.
   */
  graphLessons: z.int().min(1).optional(),
  lessons: z.int().min(1),
  name: z.string(),
  outcome: z.boolean().optional(),
  outlined: z.boolean().optional(),
  /** A language plan leaves it out because the learner's level already covers it. */
  pastLevel: z.boolean().optional(),
  phase: z.int().min(0),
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
});

const lessonRedoSchema = z.object({
  id: z.string(),
  lessonId: z.string(),
  minutes: z.number().positive(),
  status: z.enum(["pending", "done"]),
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

/** `until` is the last local day the choice holds; null keeps it until the learner changes it. */
const practiceSchema = z.object({
  amount: z.enum(PRACTICE_AMOUNTS).default("usual"),
  until: isoDateSchema.nullable().default(null),
});

const reviewSchema = z.object({
  off: z.boolean().default(false),
  until: isoDateSchema.nullable().default(null),
});

/**
 * A mock the learner asked for from a day they named: due from `from`, on the paper's `day`. Its
 * sitting's block once started, with the lesson sets studied by then, which mock spacing counts.
 */
const mockTurnSchema = z.object({
  afterSets: z.int().nonnegative().optional(),
  blockId: z.string().optional(),
  day: z.int().positive().nullable(),
  from: isoDateSchema,
  id: z.string(),
});

const mocksSchema = z.object({
  cadence: z.enum(MOCK_CADENCES).default("usual"),
  turns: z.array(mockTurnSchema).default([]),
});

const baseChoiceSchema = z.object({
  choice: z.enum(BASE_CHOICES).exclude(["essential"]),
  skillId: z.string(),
});

const planSettingsSchema = z.object({
  baseChoices: z.array(baseChoiceSchema).default([]),
  chapterLessons: z
    .array(
      z.object({ chapterId: z.string(), included: z.boolean(), lessonIds: z.array(z.string()) }),
    )
    .optional(),
  deepenings: z.array(planDeepeningSchema).optional(),
  deferredMock: z
    .object({ afterSet: z.int().positive(), day: z.int().positive().nullable() })
    .optional(),
  difficultyBias: z.enum(DIFFICULTY_BIASES).default("standard"),
  examChoices: z.array(examChoicePickSchema).default([]),
  examSubjects: z.array(z.string()).default([]),
  extras: z.array(z.string()).optional(),
  focusAreas: z.array(z.string()).default([]),
  focusParts: z.array(focusPartSchema).default([]),
  fullCourse: z.boolean().default(false),
  lessonRedos: z.array(lessonRedoSchema).optional(),
  mockReplan: z.object({ applied: z.boolean(), mockId: z.string() }).optional(),
  mocks: mocksSchema.prefault({}),
  noticeDate: isoDateSchema.nullable().default(null),
  pastBasicsAreas: z.array(z.string()).default([]),
  practice: practiceSchema.prefault({}),
  reducedAreas: z.array(z.string()).default([]),
  review: reviewSchema.prefault({}),
  skippedActivities: z.array(z.enum(LANGUAGE_ACTIVITY_TYPES)).default([]),
  skippedAreas: z.array(z.string()).default([]),
  /**
   * A language plan studies only the situations up to its aim's band. Plans laid out before that
   * rule keep every band until the learner moves their aim. Absent unless set, so those plans keep
   * the settings, and so the inputs key, they were saved with.
   */
  stopsAtAim: z.boolean().optional(),
  team: challengeTeamSchema.nullable().default(null),
  tools: z.array(toolChoiceSchema).default([]),
  writtenCadence: z.enum(WRITTEN_CADENCES).default("weekly"),
  writtenSkillIds: z.array(z.string()).optional(),
});

const planPhaseSchema = z.object({
  kind: z.enum(PLAN_PHASE_KINDS).default("learn"),
  milestone: z.string().nullable().default(null),
  name: z.string().default(""),
});

export type PlanGraph = z.infer<typeof planGraphSchema>;
export type PlanGraphSkill = PlanGraph["skills"][number];
export type PlanOptionSkill = NonNullable<PlanGraph["optionSkills"]>[number];
export type PlanSettings = z.infer<typeof planSettingsSchema>;
export type PlanPhase = z.infer<typeof planPhaseSchema>;
export type LessonRedo = z.infer<typeof lessonRedoSchema>;
export type FocusPart = z.infer<typeof focusPartSchema>;
export type PlanToolChoice = z.infer<typeof toolChoiceSchema>;
export type StoredBaseChoice = z.infer<typeof baseChoiceSchema>;
export type MockTurn = z.infer<typeof mockTurnSchema>;

export const planStateSchema = z.object({
  goal: z.object({
    /** A language goal's aim (its `targetScore`); absent from snapshots saved before it was kept. */
    aim: z.string().nullable().optional(),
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

  reportFailure("Saved plan has invalid values; only the valid ones are read", {
    error: parsed.error,
    key: name,
  });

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
