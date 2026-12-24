import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { formatCast } from "../_utils/cast";
import { type ChapterLesson, formatChapterLessons } from "../_utils/chapter-lessons";
import { type HouseWords, formatHouseWords } from "../_utils/house-words";
import { formatLocalContext, formatMoneyContext } from "../_utils/language-context";
import { formatDataTables } from "../_utils/lesson-data";
import { formatLessonDocuments } from "../_utils/lesson-documents";
import { type LessonExam, formatLessonExams } from "../_utils/lesson-exams";
import { type LessonLens, formatLessonLens } from "../_utils/lesson-lens";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { formatReadersKnow } from "../_utils/readers-know";
import { type CourseLevel } from "../curriculum/_utils/course-levels";
import { type ConfirmedDataTable } from "../data-tables/confirmed-data-table";
import { formatUsedSituations } from "../items/used-situations";
import {
  type LessonScreen,
  type LessonSpec,
  type LessonSpecSkill,
  isPlannedActivity,
} from "../lesson-spec/lesson-spec-rules";
import { type LessonVisualKind, findSharedPicture } from "../lesson-spec/lesson-visuals";
import { getWrittenKinds } from "./written-lesson-schema";

type LessonActivityTemplate = { id: string; description: string; schema: string };

export type LessonWritingContext = {
  lens?: LessonLens;
  practitioner?: boolean;
  /** What everyone who takes the lesson already has and can do, when it isn't nothing. */
  readersKnow?: string;
  language: string;
  country: string | null;
  level: CourseLevel;
  courseTitle: string;
  chapterTitle: string;
  spec: LessonSpec;
  activityTemplates: LessonActivityTemplate[];
  chapterLessons?: ChapterLesson[];
  /** What a course's lessons say, whole, when this is the test at its end. */
  courseLessons?: string;
  material?: string;
  /** The company whose own people the lesson is for; `material` is then what it wrote for them. */
  team?: string;
  /** The words that company uses and avoids. */
  houseWords?: HouseWords;
  sources?: string;
  data?: readonly ConfirmedDataTable[];
  exams?: LessonExam[];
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
  ].join("\n");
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
${formatLessonLens(context.lens)}LEVEL: ${context.level}
${formatReadersKnow(context.readersKnow)}COURSE_TITLE: ${context.courseTitle}
${context.team ? `TEAM (the company the learner works at): ${context.team}\n${formatHouseWords(context.houseWords)}` : ""}CHAPTER_TITLE: ${context.chapterTitle}
LESSON_TITLE: ${spec.title}
LESSON_DESCRIPTION: ${spec.description}
CAN_DO: ${spec.canDo}
${formatLessonExams(context.exams)}
CHAPTER_LESSONS: ${formatChapterLessons(context.chapterLessons)}${formatUsedSituations({ indent: "", situations: context.usedSituations })}

SKILLS:
${spec.skills.map((skill, index) => formatSkill(skill, index)).join("\n")}

SCREENS (${spec.screens.length}):
${screens.join("\n")}

ACTIVITY_TEMPLATES:
${formatTemplates(context.activityTemplates)}
${formatThematicMaps(context.thematicMaps)}${formatLessonDocuments({ data: formatDataTables(context.data ?? []), material: context.material, sources: context.sources })}${context.courseLessons ? `\n${formatUntrustedInput({ COURSE_LESSONS: context.courseLessons })}` : ""}`;
}

export function formatLesson(lesson: { screens: readonly object[]; summary: unknown }): string {
  const screens = lesson.screens.map((screen, index) => ({ screen: index + 1, ...screen }));

  return JSON.stringify({ screens, summary: lesson.summary }, null, 1);
}
