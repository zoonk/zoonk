import { toPlainLine } from "@zoonk/utils/text-repairs";
import {
  type LessonForms,
  type LessonScreen,
  type LessonScreenKind,
  type LessonSituation,
  type LessonSpec,
  type LessonSpecSkill,
  MAX_ALTERNATE_FORMS,
  SIMULATION_TEMPLATE,
  estimateLessonMinutes,
  isPlannedActivity,
} from "./lesson-spec-rules";
import { type LessonVisualKind } from "./lesson-visuals";

const RULE_TEMPLATE = "slots";

/** Skills are numbered from 1 in the order the lesson lists them. */
type RawLessonScreen = {
  activityTemplate: string | null;
  /** The decision's number in the plan, from 1. */
  decision?: number | null;
  brief: string;
  kind: LessonScreenKind;
  skills: number[];
  visual: string | null;
  visualKind: LessonVisualKind;
};

export type RawLessonSpec = {
  canDo: string;
  description: string;
  screens: RawLessonScreen[];
  skills: LessonSpecSkill[];
  title: string;
  opensOn?: number;
  situation?: LessonSituation | null;
  forms?: LessonForms;
};

function cleanSkill(skill: LessonSpecSkill): LessonSpecSkill {
  const name = toPlainLine(skill.name);

  return {
    description: toPlainLine(skill.description),
    example: toPlainLine(skill.example),
    hard: skill.hard,
    name,
    topic: toPlainLine(skill.topic) || name,
    useCase: toPlainLine(skill.useCase),
  };
}

/** In a lesson of one skill, a screen past the hook that names none is about that skill. */
function toSkillIndexes({
  kind,
  numbers,
  skillCount,
}: {
  kind: LessonScreenKind;
  numbers: number[];
  skillCount: number;
}) {
  const indexes = numbers
    .map((number) => number - 1)
    .filter((index) => Number.isInteger(index) && index >= 0 && index < skillCount);

  return indexes.length === 0 && kind !== "hook" && skillCount === 1 ? [0] : [...new Set(indexes)];
}

type TemplateSets = { exploreIds: ReadonlySet<string>; templateIds: ReadonlySet<string> };

/**
 * The writer can only build catalog templates, so an activity naming another becomes a regular
 * check with its brief.
 */
function normalizeActivity({
  exploreIds,
  screen,
  templateIds,
}: TemplateSets & { screen: RawLessonScreen }): Pick<LessonScreen, "activityTemplate" | "kind"> {
  const template = screen.activityTemplate?.trim() ?? "";

  if (screen.kind === "explanation") {
    return { activityTemplate: exploreIds.has(template) ? template : null, kind: screen.kind };
  }

  if (screen.kind === "decision" || screen.kind === "wayBack") {
    return { activityTemplate: templateIds.has(template) ? template : null, kind: screen.kind };
  }

  if (isPlannedActivity(screen) && templateIds.has(template)) {
    return { activityTemplate: template, kind: screen.kind };
  }

  return { activityTemplate: null, kind: screen.kind === "activity" ? "check" : screen.kind };
}

type ScreenVisual = Pick<LessonScreen, "activityTemplate" | "visual" | "visualKind">;

const DRAWN_FROM_BRIEF: ReadonlySet<LessonVisualKind> = new Set([
  "chart",
  "map",
  "table",
  "timeline",
]);

/** The learner acts on these screens, so they never wait on a picture that may fail to draw. */
const ACTING_KINDS: ReadonlySet<LessonScreenKind> = new Set(["decision", "wayBack"]);

/**
 * A screen shows one visual. What the app draws from the brief's data needs nothing more; a
 * picture needs its description and a template its id, so a kind without one falls back to the
 * other one the plan filled in. A decision is drawn by code or given in words, never a picture.
 */
function toVisual({
  activityTemplate,
  kind,
  picture,
  visualKind,
}: {
  activityTemplate: string | null;
  kind: LessonScreenKind;
  picture: string;
  visualKind: LessonVisualKind;
}): ScreenVisual {
  const nothing: ScreenVisual = { activityTemplate: null, visual: null, visualKind: "none" };
  const acting = ACTING_KINDS.has(kind);

  // An activity draws itself; its picture is one its template asks for.
  if (isPlannedActivity({ activityTemplate, kind }) || (kind === "wayBack" && activityTemplate)) {
    return { activityTemplate, visual: (!acting && picture) || null, visualKind: "template" };
  }

  if (acting) {
    return { ...nothing, visualKind: DRAWN_FROM_BRIEF.has(visualKind) ? visualKind : "none" };
  }

  if (DRAWN_FROM_BRIEF.has(visualKind)) {
    return { ...nothing, visualKind };
  }

  const asPicture: ScreenVisual | null = picture
    ? { activityTemplate: null, visual: picture, visualKind: "picture" }
    : null;

  const asTemplate: ScreenVisual | null = activityTemplate
    ? { activityTemplate, visual: null, visualKind: "template" }
    : null;

  const preferred = visualKind === "picture" ? [asPicture, asTemplate] : [asTemplate, asPicture];

  return preferred.find((visual) => visual !== null) ?? nothing;
}

function normalizeScreen({
  exploreIds,
  screen,
  skillCount,
  templateIds,
}: TemplateSets & { screen: RawLessonScreen; skillCount: number }): LessonScreen {
  const activity = normalizeActivity({ exploreIds, screen, templateIds });

  return {
    ...activity,
    ...toVisual({
      activityTemplate: activity.activityTemplate,
      kind: activity.kind,
      picture: screen.visual?.trim() ?? "",
      visualKind: screen.visualKind,
    }),
    brief: screen.brief.trim(),
    decision: toDecisionIndex(screen.decision),
    skills: toSkillIndexes({ kind: screen.kind, numbers: screen.skills, skillCount }),
  };
}

function toDecisionIndex(number: number | null | undefined): number | null {
  return typeof number === "number" && Number.isInteger(number) && number >= 1 ? number - 1 : null;
}

function isSimulationDecision(screen: LessonScreen | null | undefined): boolean {
  return screen?.kind === "decision" && screen.activityTemplate === SIMULATION_TEMPLATE;
}

/**
 * The learner's rule after a simulation is a rule slot of that situation, run on its own practice
 * case, so it reopens the last simulation decision before it. Without one, a `slots` rule stays a
 * sentence over chips, and a rule that names a simulation is a regular check.
 */
function toRuleScreen(screens: LessonScreen[], index: number, screen: LessonScreen): LessonScreen {
  const decision = screens.findLastIndex(
    (planned, position) => position < index && isSimulationDecision(planned),
  );

  if (decision !== -1) {
    return { ...screen, activityTemplate: SIMULATION_TEMPLATE, decision, visualKind: "template" };
  }

  return screen.activityTemplate === SIMULATION_TEMPLATE
    ? { ...screen, activityTemplate: null, decision: null, kind: "check", visualKind: "none" }
    : screen;
}

/**
 * A way back reopens its decision, so it is made the same way: with its template, or as picks. A
 * check replays a decision as its twist only when that decision is a simulation; otherwise it's a
 * regular check.
 */
function withDecisionTemplates(screens: LessonScreen[]): LessonScreen[] {
  return screens.map((screen, index) => {
    const decision = screen.decision === null ? null : screens[screen.decision ?? -1];
    const { activityTemplate } = screen;

    if (screen.kind === "check" && activityTemplate === SIMULATION_TEMPLATE) {
      return isSimulationDecision(decision)
        ? { ...screen, visualKind: "template" }
        : { ...screen, activityTemplate: null, decision: null, visualKind: "none" };
    }

    if (
      screen.kind === "activity" &&
      (activityTemplate === RULE_TEMPLATE || activityTemplate === SIMULATION_TEMPLATE)
    ) {
      return toRuleScreen(screens, index, screen);
    }

    if (screen.kind !== "wayBack" || decision?.kind !== "decision") {
      return screen;
    }

    return {
      ...screen,
      activityTemplate: decision.activityTemplate,
      visualKind: decision.activityTemplate ? "template" : screen.visualKind,
    };
  });
}

function cleanSituation(situation: LessonSituation | null | undefined): LessonSituation | null {
  if (!situation) {
    return null;
  }

  const cleaned = {
    goal: toPlainLine(situation.goal),
    role: toPlainLine(situation.role),
    stakes: toPlainLine(situation.stakes),
  };

  return cleaned.goal && cleaned.role ? cleaned : null;
}

function cleanForms(forms: LessonForms | undefined): LessonForms | undefined {
  if (!forms) {
    return undefined;
  }

  const alternates = forms.alternates
    .map((alternate) => ({ brief: toPlainLine(alternate.brief), form: alternate.form }))
    .filter(
      (alternate, index, all) =>
        alternate.brief &&
        alternate.form !== forms.lead &&
        all.findIndex((other) => other.form === alternate.form) === index,
    )
    .slice(0, MAX_ALTERNATE_FORMS);

  return { alternates, lead: forms.lead };
}

export function normalizeLessonSpec({
  exploreIds,
  raw,
  templateIds,
}: TemplateSets & { raw: RawLessonSpec }): LessonSpec {
  const skills = raw.skills.map((skill) => cleanSkill(skill));

  const screens = withDecisionTemplates(
    raw.screens.map((screen) =>
      normalizeScreen({ exploreIds, screen, skillCount: skills.length, templateIds }),
    ),
  );

  const forms = cleanForms(raw.forms);

  return {
    canDo: toPlainLine(raw.canDo),
    description: toPlainLine(raw.description),
    estimatedMinutes: estimateLessonMinutes(screens.map((screen) => screen.kind)),
    ...(forms ? { forms } : {}),
    ...(raw.opensOn === undefined ? {} : { opensOn: raw.opensOn }),
    screens,
    situation: cleanSituation(raw.situation),
    skills,
    title: toPlainLine(raw.title),
  };
}
