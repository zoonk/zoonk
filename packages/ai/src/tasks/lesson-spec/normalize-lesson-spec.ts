import { toPlainLine } from "@zoonk/utils/text-repairs";
import { type LessonCurriculum, type PlannedCurriculum } from "../_utils/lesson-curriculum";
import { toIconNeed } from "../icons/icon-need";
import {
  type LessonScreen,
  type LessonScreenKind,
  type LessonSpec,
  type LessonSpecSkill,
  asRetrievalCheck,
  estimateLessonMinutes,
  isPlannedActivity,
} from "./lesson-spec-rules";
import { type LessonVisualKind } from "./lesson-visuals";
import { isSkillMismatch } from "./practice-gap";

/** Skills are numbered from 1 in the order the lesson lists them. */
type RawLessonScreen = {
  activityTemplate: string | null;
  brief: string;
  kind: LessonScreenKind;
  skills: number[];
  visual: string | null;
  visualKind: LessonVisualKind;
};

export type RawLessonSpec = {
  canDo: string;
  description: string;
  drawingSkill?: boolean;
  speakingSkill?: boolean;
  writingSkill?: boolean;
  practiceFit?: { action: string; limitation: string | null; template: string };
  screens: RawLessonScreen[];
  skills: LessonSpecSkill[];
  title: string;
  opensOn?: number;
  /** Parts and screens are numbered from 1. */
  coverage?: PlannedCurriculum["coverage"];
  things?: PlannedCurriculum["things"];
};

function toIndexes(numbers: readonly number[]): number[] {
  return [...new Set(numbers)].map((number) => number - 1);
}

function toPlannedCurriculum({
  coverage = [],
  curriculum,
  things = [],
}: Partial<Pick<PlannedCurriculum, "coverage" | "things">> & {
  curriculum: LessonCurriculum;
}): PlannedCurriculum {
  return {
    ...curriculum,
    coverage: coverage.map(({ part, practicedOn, taughtOn }) => ({
      part: part - 1,
      practicedOn: toIndexes(practicedOn),
      taughtOn: toIndexes(taughtOn),
    })),
    things: things.flatMap(({ look, name }) => {
      const need = toIconNeed({ description: look, name: look, searchWords: look.split(" ") });
      return need ? [{ look: need.name, name: toPlainLine(name) }] : [];
    }),
  };
}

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

/**
 * A screen shows one visual. What the app draws from the brief's data needs nothing more; a
 * picture needs its description and a template its id, so a kind without one falls back to the
 * other one the plan filled in.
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

  // An activity draws itself; its picture is one its template asks for.
  if (isPlannedActivity({ activityTemplate, kind })) {
    return { activityTemplate, visual: picture || null, visualKind: "template" };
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
    skills: toSkillIndexes({ kind: screen.kind, numbers: screen.skills, skillCount }),
  };
}

function practiceGap(raw: RawLessonSpec, screen: RawLessonScreen) {
  if (screen.kind !== "application") {
    return null;
  }

  if (raw.practiceFit?.limitation) {
    const { action, limitation, template } = raw.practiceFit;
    return { action, limitation, template };
  }

  if (
    isSkillMismatch({
      drawingSkill: raw.drawingSkill,
      speakingSkill: raw.speakingSkill,
      template: screen.activityTemplate,
      writingSkill: raw.writingSkill,
    })
  ) {
    return {
      action: raw.practiceFit?.action ?? raw.canDo,
      limitation: skillLimitation(screen.activityTemplate?.trim()),
      template: screen.activityTemplate?.trim() ?? "",
    };
  }

  return null;
}

function skillLimitation(template: string | undefined) {
  if (template === "sketch") {
    return "Drawing a diagram cannot replace doing the skill.";
  }

  if (template === "speak") {
    return "Speaking about the skill cannot replace doing it.";
  }

  return "Writing an answer cannot replace doing the skill.";
}

function plannedScreen(raw: RawLessonSpec, screen: RawLessonScreen): RawLessonScreen {
  if (
    isSkillMismatch({
      drawingSkill: raw.drawingSkill,
      speakingSkill: raw.speakingSkill,
      template: screen.activityTemplate,
      writingSkill: raw.writingSkill,
    })
  ) {
    return {
      ...screen,
      activityTemplate: null,
      brief: raw.canDo,
      visual: null,
      visualKind: "none",
    };
  }

  return screen.kind === "application" && raw.practiceFit?.limitation
    ? { ...screen, activityTemplate: null }
    : screen;
}

export function normalizeLessonSpec({
  curriculum,
  exploreIds,
  raw,
  templateIds,
}: TemplateSets & { curriculum?: LessonCurriculum; raw: RawLessonSpec }): LessonSpec {
  const skills = raw.skills.map((skill) => cleanSkill(skill));

  const normalized = raw.screens.map((screen) =>
    normalizeScreen({
      exploreIds,
      screen: plannedScreen(raw, screen),
      skillCount: skills.length,
      templateIds,
    }),
  );

  const practice = normalized.findLast(
    (screen) => screen.kind === "application" && screen.activityTemplate,
  );

  const screens = normalized.map((screen) =>
    practice && screen.kind === "application" && screen !== practice
      ? asRetrievalCheck(screen)
      : screen,
  );

  const practiceLosses = raw.screens.flatMap<NonNullable<LessonSpec["practiceLosses"]>[number]>(
    (screen, index) => {
      const fit = practiceGap(raw, screen);

      if (fit) {
        return [
          {
            ...fit,
            reason: "missingTool",
            screen: index,
            skill:
              screens[index]?.skills.flatMap((i) => skills[i]?.name ?? []).join(", ") || raw.canDo,
            template: fit?.limitation ? fit.template : (screen.activityTemplate?.trim() ?? ""),
          },
        ];
      }

      const template = screen.activityTemplate?.trim();

      if (!template || screen.kind === "explanation" || screens[index]?.activityTemplate) {
        return [];
      }

      if (!templateIds.has(template)) {
        return [{ reason: "unknownTemplate" as const, screen: index, template }];
      }

      const reason =
        screen.kind === "application" ? ("extraApplication" as const) : ("wrongKind" as const);

      return [{ reason, screen: index, template }];
    },
  );

  return {
    ...(practiceLosses.length > 0 && { practiceLosses }),
    ...(curriculum && {
      curriculum: toPlannedCurriculum({ coverage: raw.coverage, curriculum, things: raw.things }),
    }),
    canDo: toPlainLine(raw.canDo),
    description: toPlainLine(raw.description),
    estimatedMinutes: estimateLessonMinutes(screens.map((screen) => screen.kind)),
    ...(raw.opensOn === undefined ? {} : { opensOn: raw.opensOn }),
    screens,
    skills,
    title: toPlainLine(raw.title),
  };
}
