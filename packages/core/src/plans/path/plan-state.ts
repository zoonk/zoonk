import { CourseLevel } from "@zoonk/db/enums";
import { isJsonObject } from "@zoonk/utils/json";
import { LANGUAGE_FOCUSES } from "@zoonk/utils/language-focus";
import { reportFailure } from "@zoonk/utils/logger";
import { z } from "zod";
import { examChoicePickSchema } from "../../exams/choices/exam-choice-contract";
import { LANGUAGE_ACTIVITY_TYPES } from "../../language/activities/language-activities";
import { instrumentIdSchema } from "../../library/instruments/play-contract";
import { planDeepeningSchema } from "./deepening-settings";

export const MOCK_CADENCES = ["usual", "weekly", "off"] as const;
export const DIFFICULTY_BIASES = ["easier", "standard", "harder"] as const;
export const AREA_STARTS = ["pastBasics", "basics"] as const;
export const WRITTEN_CADENCES = ["weekly", "biweekly", "finalWeeks"] as const;

export const BASE_CHOICES = ["deep", "essential", "quick", "skip"] as const;

export type BaseChoice = (typeof BASE_CHOICES)[number];
export type MockCadence = (typeof MOCK_CADENCES)[number];
export type DifficultyBias = (typeof DIFFICULTY_BIASES)[number];
export type WrittenCadence = (typeof WRITTEN_CADENCES)[number];
const isoDateSchema = z.iso.date();

/** A graph saved before `round` existed holds it as `phase`. */
function withRound(skill: unknown): unknown {
  return isJsonObject(skill) && skill.round === undefined
    ? { ...skill, round: skill.phase }
    : skill;
}

/** `weight` is the exam weight, 1 to 5, or null. */
const graphSkillFields = z.object({
  area: z.string().nullable().default(null),
  /**
   * The learner asked for it by name: a language plan teaches it wherever its course does, and an
   * exam's keeps it through a new reading of its notice and gives lessons on it though it belongs
   * to the written test (`outcome`).
   */
  asked: z.boolean().optional(),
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
   * The lessons the skill graph gives a language situation, on a plan saved while plans still
   * shrank one to the learner's hours.
   */
  graphLessons: z.int().min(1).optional(),
  lessons: z.int().min(1),
  name: z.string(),
  outcome: z.boolean().optional(),
  outlined: z.boolean().optional(),
  /** A language plan leaves it out because the learner's level already covers it. */
  pastLevel: z.boolean().optional(),
  /**
   * The pass over the material it belongs to: the simple version or an exam's foundations first (0),
   * deeper later.
   */
  round: z.int().min(0),
  skillId: z.string(),
  subject: z.string().optional(),
  /** The source's topic texts exactly, so the syllabus can tick each one; absent when unknown. */
  topics: z.array(z.string()).optional(),
  weight: z.number().nullable().default(null),
});

const graphSkillSchema = z.preprocess(withRound, graphSkillFields);

const optionSkillSchema = z.preprocess(
  withRound,
  graphSkillFields.extend({ after: z.string().nullable().default(null) }),
);

export const planGraphSchema = z.object({
  courseOutline: z
    .object({
      courseId: z.string(),
      /** The plan ends with this chapter; absent when it runs to the course's end. */
      endChapterId: z.string().optional(),
      /** The instrument its lessons play: the plan practices with sets instead of questions. */
      instrument: instrumentIdSchema.optional(),
      levels: z.array(z.enum(CourseLevel)),
      startChapterId: z.string().nullable(),
    })
    .optional(),
  editionCandidate: z.boolean().optional(),
  extraSkills: z.array(graphSkillSchema).optional(),
  optionSkills: z.array(optionSkillSchema).optional(),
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

/** `until` is the last local day the choice holds; null keeps it until the learner changes it. */
const reviewSchema = z.object({
  off: z.boolean().default(false),
  until: isoDateSchema.nullable().default(null),
});

/**
 * A mock the learner asked for from a day they named: due from `from`, on the paper's `day`. Its
 * sitting's block once started, with the lessons studied by then, which mock spacing counts.
 */
const mockTurnSchema = z.object({
  afterLessons: z.int().nonnegative().optional(),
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

/**
 * Where the learner wants a chapter of their path: before everything else, at the end of its level,
 * or not at all. Kept by the topics it teaches, so it holds for a chapter nobody has outlined yet
 * and for one outlined again.
 */
export const CHAPTER_PLACES = ["next", "later", "out"] as const;

const chapterMoveSchema = z.object({
  /** One added back waits for the chapter the learner is in; one they ask for comes at once. */
  afterCurrent: z.boolean().optional(),
  /**
   * A chapter from before the learner's start (`startChapterId`), whose topics one still ahead can
   * teach too. Absent for any other.
   */
  chapterId: z.string().optional(),
  skillIds: z.array(z.string()).min(1),
  to: z.enum(CHAPTER_PLACES),
});

/** Asked for when lessons felt too hard. */
const easyRoundSchema = z.object({ id: z.string() });

const planSettingsSchema = z.object({
  /** The exam topics its past papers ask a lot. Absent unless there are any. */
  askedOften: z.array(z.string()).optional(),
  baseChoices: z.array(baseChoiceSchema).default([]),
  chapterLessons: z
    .array(
      z.object({ chapterId: z.string(), included: z.boolean(), lessonIds: z.array(z.string()) }),
    )
    .optional(),
  /** The newest first. Absent unless set, so plans nobody rearranged keep their inputs key. */
  chapterMoves: z.array(chapterMoveSchema).optional(),
  /**
   * When the learner last changed the order of their chapters, or took that back. Only a lesson
   * opened since holds its place (`holdsPlace`). Absent like the moves.
   */
  chaptersMovedAt: z.iso.datetime().optional(),
  deepenings: z.array(planDeepeningSchema).optional(),
  difficultyBias: z.enum(DIFFICULTY_BIASES).default("standard"),
  easyRound: easyRoundSchema.optional(),
  examChoices: z.array(examChoicePickSchema).default([]),
  examSubjects: z.array(z.string()).default([]),
  extras: z.array(z.string()).optional(),
  focusAreas: z.array(z.string()).default([]),
  focusParts: z.array(focusPartSchema).default([]),
  fullCourse: z.boolean().default(false),
  /** The exam topics on the path whose learner has shown they know them. Absent unless there are any. */
  knownTopics: z.array(z.string()).optional(),
  lessonRedos: z.array(lessonRedoSchema).optional(),
  /** The level a language plan showed when its course's chapters were replaced, which it never shows less than. */
  levelReached: z.string().optional(),
  mockReplan: z.object({ applied: z.boolean(), mockId: z.string() }).optional(),
  mocks: mocksSchema.prefault({}),
  /** A full mock put off until the stop `afterKey` names is over. */
  movedMock: z.object({ afterKey: z.string(), day: z.int().positive().nullable() }).optional(),
  noticeDate: isoDateSchema.nullable().default(null),
  pastBasicsAreas: z.array(z.string()).default([]),
  reducedAreas: z.array(z.string()).default([]),
  review: reviewSchema.prefault({}),
  /** The exam topics the next Review checks, since the learner may know them already. Absent like those. */
  reviewChecks: z.array(z.string()).optional(),
  skippedActivities: z.array(z.enum(LANGUAGE_ACTIVITY_TYPES)).default([]),
  skippedAreas: z.array(z.string()).default([]),
  /**
   * The chapter of its course a language plan starts on, for a learner who doesn't start from zero:
   * the ones before it are passed over. Kept from the plan's first layout (`loadPlanStart`).
   */
  startChapterId: z.string().optional(),
  /**
   * A language plan studies only the situations up to its aim's band. Plans laid out before that
   * rule keep every band until the learner moves their aim. Absent unless set, so those plans keep
   * the settings, and so the inputs key, they were saved with.
   */
  stopsAtAim: z.boolean().optional(),
  /** When the plan asks for written answers, once the learner chose it (`getWrittenCadence`). */
  writtenCadenceChoice: z.enum(WRITTEN_CADENCES).optional(),
  writtenSkillIds: z.array(z.string()).optional(),
});

export type PlanGraph = z.infer<typeof planGraphSchema>;
export type PlanGraphSkill = PlanGraph["skills"][number];
export type PlanOptionSkill = NonNullable<PlanGraph["optionSkills"]>[number];
export type PlanSettings = z.infer<typeof planSettingsSchema>;
export type LessonRedo = z.infer<typeof lessonRedoSchema>;
export type ChapterMove = z.infer<typeof chapterMoveSchema>;
export type FocusPart = z.infer<typeof focusPartSchema>;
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
    fallback: { skills: [] },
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
