import { normalizeIdentityText } from "@zoonk/utils/identity-key";
import { type CourseLevel } from "../curriculum/_utils/course-levels";
import { type LensForm } from "../profile/lens-catalog";
import { type LessonVisualKind } from "./lesson-visuals";

/**
 * `application` becomes a check (or an activity) set in a realistic situation. `guess` is the
 * unscored question that follows the first explanation. A situation lesson acts first: `decision`
 * is the learner's unscored move before the idea is explained, and `wayBack` reopens it to change
 * one thing and compare.
 */
export const LESSON_SCREEN_KINDS = [
  "hook",
  "explanation",
  "guess",
  "workedExample",
  "check",
  "activity",
  "application",
  "decision",
  "wayBack",
] as const;

export type LessonScreenKind = (typeof LESSON_SCREEN_KINDS)[number];

export type LessonSpecSkill = {
  name: string;
  topic: string;
  description: string;
  example: string;
  useCase: string;
  /** Hard skills get a worked example before the learner tries alone. */
  hard: boolean;
};

export type LessonScreen = {
  kind: LessonScreenKind;
  /** Indexes into the lesson's `skills`. */
  skills: number[];
  brief: string;
  visualKind: LessonVisualKind;
  /** The picture's description, only when `visualKind` is a picture. */
  visual: string | null;
  activityTemplate: string | null;
  /**
   * On a situation's explanation, the decision it explains; on its way back, the decision it
   * reopens. An index into the lesson's `screens`, from 0.
   */
  decision?: number | null;
};

/** The job a situation lesson puts the learner in; `goal` is the title of its acting screens. */
export type LessonSituation = { role: string; goal: string; stakes: string };

/** The lead form is paid with the lesson; each alternate is drawn when a learner asks for it. */
export type LessonForms = { lead: LensForm; alternates: { form: LensForm; brief: string }[] };

export const MAX_ALTERNATE_FORMS = 2;

/** A plan written before situations, or an explanation lesson, has no decision to act on. */
export function hasSituation(spec: Pick<LessonSpec, "screens" | "situation">): boolean {
  return Boolean(spec.situation) && spec.screens.some((screen) => screen.kind === "decision");
}

/** A decision over turns, which code runs move by move; not an activity template. */
export const SIMULATION_TEMPLATE = "simulation";

/** A screen that replays its decision's situation: the twist check, or the learner's rule. */
export function replaysSimulation({
  activityTemplate,
  kind,
}: Pick<LessonScreen, "activityTemplate" | "kind">): boolean {
  return (kind === "check" || kind === "activity") && activityTemplate === SIMULATION_TEMPLATE;
}

export function isPlannedActivity({
  activityTemplate,
  kind,
}: Pick<LessonScreen, "activityTemplate" | "kind">): boolean {
  return (
    kind === "activity" ||
    ((kind === "application" || kind === "decision") && Boolean(activityTemplate)) ||
    replaysSimulation({ activityTemplate, kind })
  );
}

const INSTRUMENT_KINDS: ReadonlySet<LessonScreenKind> = new Set([
  "activity",
  "application",
  "check",
  "decision",
  "explanation",
  "wayBack",
]);

/**
 * Screens whose template the app runs (an activity, an application or a decision made through one,
 * the way back that reopens it, an explanation's explore). They're written after the reading
 * lesson publishes, so no learner waits on them.
 */
export function getInstrumentScreens(spec: Pick<LessonSpec, "screens">): number[] {
  return spec.screens.flatMap((screen, index) =>
    screen.activityTemplate && INSTRUMENT_KINDS.has(screen.kind) ? [index] : [],
  );
}

/**
 * The plan the first write follows: every instrument screen as the reading screen it stands in for
 * (an activity as a check, a decision as a pick among moves, an explanation without its explore), so
 * the lesson is complete before any template is written.
 */
export function toReadingSpec(spec: LessonSpec): LessonSpec {
  const instruments = new Set(getInstrumentScreens(spec));

  return {
    ...spec,
    screens: spec.screens.map((screen, index) => {
      if (!instruments.has(index)) {
        return screen;
      }

      return {
        ...screen,
        activityTemplate: null,
        kind: screen.kind === "activity" ? "check" : screen.kind,
        visualKind: screen.visualKind === "template" ? "none" : screen.visualKind,
      };
    }),
  };
}

export type LessonSpec = {
  title: string;
  description: string;
  canDo: string;
  skills: LessonSpecSkill[];
  screens: LessonScreen[];
  /** Computed from the screen plan, never written by a model. */
  estimatedMinutes: number;
  /** A second take's opening wrong answer: its number in the list the plan was given, from 1. */
  opensOn?: number;
  /** Null for an explanation lesson; plans written before situations have none. */
  situation?: LessonSituation | null;
  forms?: LessonForms;
};

/** Screens are a tweet long, so a lesson goes deep in more of them rather than longer ones. */
export const LESSON_SIZE = {
  maxMinutes: 5,
  /** An advanced idea that can't be split, such as a derivation. */
  maxUnsplittableMinutes: 6,
  minMinutes: 2,
} as const;

const SECONDS_PER_MINUTE = 60;

/** Reading or doing time per screen for a typical learner, calibrated to 5 to 16 screens in 2 to 5 minutes. */
const SCREEN_SECONDS: Record<LessonScreenKind, number> = {
  activity: 40,
  application: 40,
  check: 20,
  decision: 30,
  explanation: 15,
  guess: 20,
  hook: 15,
  wayBack: 25,
  workedExample: 45,
};

const PRACTICE_KINDS: ReadonlySet<LessonScreenKind> = new Set(["check", "activity", "application"]);

const SKILL_TEACHING_KINDS: ReadonlySet<LessonScreenKind> = new Set([
  "activity",
  "explanation",
  "workedExample",
]);

type LessonSpecIssueCode =
  | "activityTemplate"
  | "application"
  | "decision"
  | "hook"
  | "situationSize"
  | "skillReference"
  | "unpracticedSkill"
  | "untaughtSkill";

export type LessonSpecIssue = { code: LessonSpecIssueCode; detail: string };

export function estimateLessonMinutes(kinds: readonly LessonScreenKind[]): number {
  const seconds = kinds.reduce((total, kind) => total + SCREEN_SECONDS[kind], 0);
  return Math.max(LESSON_SIZE.minMinutes, Math.round(seconds / SECONDS_PER_MINUTE));
}

/** An advanced lesson may run a minute longer when its single idea can't be split. */
export function getMaxLessonMinutes({
  level,
  skillCount,
}: {
  level: CourseLevel;
  skillCount: number;
}): number {
  return level === "advanced" && skillCount === 1
    ? LESSON_SIZE.maxUnsplittableMinutes
    : LESSON_SIZE.maxMinutes;
}

function getOpeningIssue(spec: LessonSpec) {
  const { screens } = spec;
  const hooks = screens.filter((screen) => screen.kind === "hook").length;

  if (spec.situation) {
    return (
      (screens[0]?.kind !== "explanation" || hooks > 0) && {
        code: "hook" as const,
        detail: "A situation lesson opens with a context explanation and has no hook.",
      }
    );
  }

  return (
    (screens[0]?.kind !== "hook" || hooks !== 1) && {
      code: "hook" as const,
      detail: "The lesson must open with exactly one hook screen.",
    }
  );
}

/** Screens that can explain a decision: the players move them ahead of it under Explain first. */
const EXPLAINING_KINDS: ReadonlySet<LessonScreenKind> = new Set(["explanation", "workedExample"]);

/** Every explanation and way back of a situation points at a decision planned before it. */
function getDecisionIssues(spec: LessonSpec) {
  const { screens } = spec;
  const decisions = screens.flatMap((screen, index) => (screen.kind === "decision" ? [index] : []));
  const acted = spec.situation ? decisions.length > 0 : decisions.length === 0;

  const pointsAtDecision = screens.every((screen, index) => {
    const target = screen.decision ?? null;

    if (screen.kind === "wayBack") {
      return target !== null && target < index && decisions.includes(target);
    }

    return (
      target === null ||
      ((EXPLAINING_KINDS.has(screen.kind) || replaysSimulation(screen)) &&
        decisions.includes(target))
    );
  });

  return [
    !acted && {
      code: "decision" as const,
      detail: spec.situation
        ? "A situation lesson needs a decision screen."
        : "Only a situation lesson has decision screens.",
    },
    !pointsAtDecision && {
      code: "decision" as const,
      detail: "A screen points at a screen that isn't one of the lesson's decisions.",
    },
  ].filter((issue) => issue !== false);
}

/**
 * A situation lesson fits one short sitting on a phone. Its decision, consequence, explanations and
 * way back each take a screen or two to read, so a law lesson planned at 15 screens ran to 36 phone
 * views; the planner splits or trims one longer than this.
 */
const MAX_SITUATION_SCREENS = 12;

function getShapeIssues(spec: LessonSpec) {
  const { screens } = spec;
  const applications = screens.filter((screen) => screen.kind === "application").length;

  return [
    getOpeningIssue(spec),
    ...getDecisionIssues(spec),
    hasSituation(spec) &&
      screens.length > MAX_SITUATION_SCREENS && {
        code: "situationSize" as const,
        detail: `A situation lesson has ${screens.length} screens; split it or trim it to ${MAX_SITUATION_SCREENS}.`,
      },
    (applications !== 1 || screens.at(-1)?.kind !== "application") && {
      code: "application" as const,
      detail: `Has ${applications} application screens; a lesson ends with exactly one.`,
    },
    screens.some((screen) => screen.kind === "activity" && !screen.activityTemplate) && {
      code: "activityTemplate" as const,
      detail: "An activity screen has no template from the catalog.",
    },
  ].filter((issue) => issue !== false);
}

function screensFor({
  kinds,
  screens,
  skill,
}: {
  kinds: ReadonlySet<LessonScreenKind>;
  screens: readonly LessonScreen[];
  skill: number;
}): boolean {
  return screens.some((screen) => kinds.has(screen.kind) && screen.skills.includes(skill));
}

function getSkillIssues(spec: LessonSpec): LessonSpecIssue[] {
  const { screens, skills } = spec;

  const badReference = screens.some(
    (screen) =>
      screen.kind !== "hook" &&
      (screen.skills.length === 0 || screen.skills.some((skill) => skill >= skills.length)),
  );

  const perSkill = skills.flatMap((skill, index) =>
    [
      !screensFor({ kinds: SKILL_TEACHING_KINDS, screens, skill: index }) && {
        code: "untaughtSkill" as const,
        detail: `No screen teaches "${skill.name}".`,
      },
      !screensFor({ kinds: PRACTICE_KINDS, screens, skill: index }) && {
        code: "unpracticedSkill" as const,
        detail: `No check or activity makes the learner use "${skill.name}".`,
      },
    ].filter((issue) => issue !== false),
  );

  return [
    ...(badReference
      ? [
          {
            code: "skillReference" as const,
            detail: "A screen points at no skill or a missing one.",
          },
        ]
      : []),
    ...perSkill,
  ];
}

/**
 * Only a part the lesson can't do without, or a reference the writer can't follow, is a rule. Size
 * and pacing (screens before a check, the guess, a worked example for a hard skill) are
 * targets the prompt sets: a plan a little off them reads fine, and a second plan rarely changes it.
 */
export function getLessonSpecIssues(spec: LessonSpec): LessonSpecIssue[] {
  return [...getShapeIssues(spec), ...getSkillIssues(spec)];
}

export function getDeepeningTitleProblem({
  anchorTitle,
  title,
}: {
  anchorTitle: string;
  title: string;
}) {
  return normalizeIdentityText(anchorTitle) === normalizeIdentityText(title)
    ? "The follow-up lesson needs a title distinct from its anchor."
    : null;
}
