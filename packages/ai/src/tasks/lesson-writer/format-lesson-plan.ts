import { formatCast } from "../_utils/cast";
import { type ChapterLesson, formatChapterLessons } from "../_utils/chapter-lessons";
import { formatLocalContext, formatMoneyContext } from "../_utils/language-context";
import { formatDataTables } from "../_utils/lesson-data";
import { formatLessonDocuments } from "../_utils/lesson-documents";
import { type LessonExam, formatLessonExams } from "../_utils/lesson-exams";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { type CourseLevel } from "../curriculum/_utils/course-levels";
import { type ConfirmedDataTable } from "../data-tables/confirmed-data-table";
import { formatUsedSituations } from "../items/used-situations";
import {
  type LessonScreen,
  type LessonSpec,
  type LessonSpecSkill,
  hasSituation,
  isPlannedActivity,
  replaysSimulation,
} from "../lesson-spec/lesson-spec-rules";
import { type LessonVisualKind, findSharedPicture } from "../lesson-spec/lesson-visuals";
import { getWrittenKinds } from "./written-lesson-schema";

type LessonActivityTemplate = { id: string; description: string; schema: string };

export type LessonWritingContext = {
  practitioner?: boolean;
  language: string;
  country: string | null;
  level: CourseLevel;
  courseTitle: string;
  chapterTitle: string;
  spec: LessonSpec;
  activityTemplates: LessonActivityTemplate[];
  chapterLessons?: ChapterLesson[];
  material?: string;
  sources?: string;
  data?: readonly ConfirmedDataTable[];
  exams?: LessonExam[];
  setup?: boolean;
  shortAnswers?: boolean;
  usedSituations?: readonly string[];
  thematicMaps?: string;
};

export type LessonProblem = { screen: number | null; problem: string; source?: "check" | "review" };

function formatLessonProblem({ problem, screen, source }: LessonProblem): string {
  const location = screen === null ? "Whole lesson" : `Screen ${screen + 1}`;
  const label = source === "check" ? "automatic check" : "reviewer";
  const attribution = source ? ` (${label})` : "";
  return `- ${location}${attribution}: ${problem}`;
}

export function formatLessonProblems(problems: readonly LessonProblem[]): string {
  return problems.map((problem) => formatLessonProblem(problem)).join("\n");
}

function formatSkill(skill: LessonSpecSkill, index: number): string {
  return [
    `${index + 1}. ${skill.name} (${skill.hard ? "hard" : "not hard"})`,
    `   Idea: ${skill.description}`,
    `   Example: ${skill.example}`,
    `   Real life: ${skill.useCase}`,
  ].join("\n");
}

const DRAWN_VISUALS: Partial<Record<LessonVisualKind, string>> = {
  chart: "a chart the app draws, with the brief's data",
  map: "a map the app draws, with the brief's value or class for each place",
  table: "a table the app draws, with the brief's data",
  timeline: "a timeline the app draws, with the brief's dates",
};

function formatVisual({
  index,
  screen,
  screens,
}: {
  index: number;
  screen: LessonScreen;
  screens: readonly LessonScreen[];
}): string {
  const picture = `   Visual: ${screen.visual ? `a picture: ${screen.visual}` : "none"}`;

  if (isPlannedActivity(screen)) {
    return `${picture}\n   Activity template: ${screen.activityTemplate}`;
  }

  const shared = findSharedPicture(screens, index);

  if (shared !== null) {
    return `   Visual: the picture of screen ${shared + 1} again, as its \`image\``;
  }

  if (screen.visualKind === "template") {
    return `   Explore template: ${screen.activityTemplate}`;
  }

  const drawn = DRAWN_VISUALS[screen.visualKind];

  return drawn ? `   Visual: ${drawn}` : picture;
}

function formatScreen({
  index,
  screen,
  screens,
  skills,
  shortAnswers,
}: {
  index: number;
  screen: LessonScreen;
  screens: readonly LessonScreen[];
  skills: readonly LessonSpecSkill[];
  shortAnswers: boolean;
}): string {
  const skillNames = screen.skills.flatMap((skill) => skills[skill]?.name ?? []);
  const kinds = getWrittenKinds({ ...screen, shortAnswers });

  return [
    `${index + 1}. ${screen.kind}, written as: ${kinds.join(" or ")}`,
    `   Skills: ${skillNames.length > 0 ? skillNames.join("; ") : "none"}`,
    `   Brief: ${screen.brief}`,
    formatVisual({ index, screen, screens }),
    formatDecisionLink(screen),
  ]
    .filter((line) => line !== null)
    .join("\n");
}

function formatDecisionLink(screen: LessonScreen): string | null {
  const decision = screen.decision ?? null;

  if (decision === null) {
    return null;
  }

  if (screen.kind === "wayBack") {
    return `   Reopens: the decision on screen ${decision + 1}`;
  }

  return replaysSimulation(screen)
    ? `   Replays: the situation of the decision on screen ${decision + 1}`
    : `   Explains: the decision on screen ${decision + 1}`;
}

function formatSituation(spec: LessonSpec): string {
  const { situation } = spec;

  if (!situation || !hasSituation(spec)) {
    return "";
  }

  return `\nSITUATION:\n- Role: ${situation.role}\n- Goal: ${situation.goal}\n- Stakes: ${situation.stakes}\n`;
}

function formatTemplates(templates: readonly LessonActivityTemplate[]): string {
  if (templates.length === 0) {
    return "none";
  }

  return templates
    .map(
      (template) =>
        `<template id="${template.id}">\n${template.description}\nJSON schema of the activity content: ${template.schema}\n</template>`,
    )
    .join("\n");
}

function getToday(): string {
  return new Date().toISOString().slice(0, "yyyy-mm-dd".length);
}

function formatThematicMaps(thematicMaps: string | undefined): string {
  return thematicMaps
    ? `\nMAP_REGION_IDS (\`id = English name\`, by \`baseMapId\`):\n${thematicMaps}\n`
    : "";
}

export function formatLessonPlan(context: LessonWritingContext): string {
  const { spec } = context;

  const screens = spec.screens.map((screen, index) =>
    formatScreen({
      index,
      screen,
      screens: spec.screens,
      shortAnswers: Boolean(context.shortAnswers),
      skills: spec.skills,
    }),
  );

  return `
LANGUAGE: ${getPromptLanguageName({ language: context.language, region: context.country })}
${formatLocalContext({ country: context.country, language: context.language, shared: !context.material })}
${formatMoneyContext({ country: context.country, language: context.language })}
${formatCast({ country: context.country, language: context.language, seed: `${context.courseTitle}:${spec.title}` })}
LEVEL: ${context.level}${context.setup ? `\nTODAY: ${getToday()}` : ""}
COURSE_TITLE: ${context.courseTitle}
CHAPTER_TITLE: ${context.chapterTitle}
LESSON_TITLE: ${spec.title}
LESSON_DESCRIPTION: ${spec.description}
CAN_DO: ${spec.canDo}
${formatLessonExams(context.exams)}
CHAPTER_LESSONS: ${formatChapterLessons(context.chapterLessons)}${formatUsedSituations({ indent: "", situations: context.usedSituations })}

SKILLS:
${spec.skills.map((skill, index) => formatSkill(skill, index)).join("\n")}
${formatSituation(spec)}
SCREENS (${spec.screens.length}):
${screens.join("\n")}

ACTIVITY_TEMPLATES:
${formatTemplates(context.activityTemplates)}
${formatThematicMaps(context.thematicMaps)}${formatLessonDocuments({ data: formatDataTables(context.data ?? []), material: context.material, sources: context.sources })}`;
}
