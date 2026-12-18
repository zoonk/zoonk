import "server-only";
import {
  type LessonSpec,
  type LessonSpecSkill,
  toReadingSpec,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type CourseLevel, type Skill, prisma } from "@zoonk/db";
import { isSetupSkillIdentityKey } from "@zoonk/utils/identity-key";
import { normalizeString } from "@zoonk/utils/string";
import {
  type WriterActivityTemplate,
  describeActivityTemplates,
} from "../../activities/writer-templates";
import { getLessonAudience, getLessonCountry } from "../../content-country";
import { loadLessonDataTables } from "../../data-tables/load-data-tables";
import { type HeldBackDraft, parseHeldBackDrafts } from "../../generation/held-back-drafts";
import { loadUsedSituations } from "../../items/used-situations";
import { type LessonWritingContext } from "../../quality/lesson-quality-gate";
import { formatThematicMapIds } from "../../quality/map-visuals";
import { getSiblingsChapterId } from "../../quick-lessons/quick-lesson-identity";
import { type MaterialPage, formatMaterialPages } from "../../sources/material-pages";
import { type ChapterLesson, loadChapterLessons } from "./chapter-lessons";
import { loadLessonExams, loadLessonShortAnswers } from "./lesson-exams";
import { loadLessonDocuments } from "./lesson-sources";
import { parseStoredLessonSpec } from "./stored-lesson-spec";

const MAX_LESSON_SITUATIONS = 32;

export type LessonWritingInputs = {
  country: string | null;
  practitioner?: boolean;
  activityTemplates: WriterActivityTemplate[];
  usedSituations?: string[];
  chapterLessons: ChapterLesson[];
  chapterTitle: string;
  courseTitle: string;
  data: NonNullable<LessonWritingContext["data"]>;
  exams: NonNullable<LessonWritingContext["exams"]>;
  heldBackDrafts: HeldBackDraft[];
  language: string;
  level: CourseLevel;
  skillIds: (string | null)[];
  spec: LessonSpec;
  material: MaterialPage[];
  ownerId: string | null;
  setup: boolean;
  sources: MaterialPage[];
  shortAnswers: boolean;
};

type LessonWritingState =
  | { status: "notClaimed" }
  | { status: "missingSpec" }
  | { inputs: LessonWritingInputs; status: "ready" };

function matchSpecSkills({
  lessonSkills,
  specSkills,
}: {
  lessonSkills: readonly Skill[];
  specSkills: readonly LessonSpecSkill[];
}): (string | null)[] {
  const byName = new Map(lessonSkills.map((skill) => [skill.normalizedName, skill.id]));
  return specSkills.map((skill) => byName.get(normalizeString(skill.name)) ?? null);
}

async function findLessonToWrite(lessonId: string) {
  return prisma.lesson.findUnique({
    include: {
      homeChapter: { include: { homeCourse: true } },
      skills: { include: { skill: true }, orderBy: [{ createdAt: "asc" }, { skillId: "asc" }] },
    },
    omit: { summary: true },
    where: { id: lessonId },
  });
}

type LessonToWrite = NonNullable<Awaited<ReturnType<typeof findLessonToWrite>>>;

function toMaterialQuery(spec: LessonSpec): string {
  return [
    spec.title,
    spec.description,
    ...spec.skills.flatMap((skill) => [skill.name, skill.description, skill.example]),
  ].join(" ");
}

async function toWritingState(lesson: LessonToWrite): Promise<LessonWritingState> {
  const spec = parseStoredLessonSpec(lesson.spec);

  if (!spec) {
    return { status: "missingSpec" };
  }

  const goalsOf = {
    chapterId: lesson.homeChapterId,
    courseId: lesson.homeChapter?.homeCourseId ?? null,
    lessonId: lesson.id,
  };

  const [{ material, sources }, chapterLessons, exams, shortAnswers, usedSituations, data] =
    await Promise.all([
      loadLessonDocuments({ ...goalsOf, query: toMaterialQuery(spec) }),
      loadChapterLessons({
        chapterId: getSiblingsChapterId(lesson),
        lessonId: lesson.id,
        ownerId: lesson.ownerId,
      }),
      loadLessonExams({ ...goalsOf, language: lesson.language }),
      loadLessonShortAnswers({ ...goalsOf, language: lesson.language }),
      loadUsedSituations({
        includeMockReserve: true,
        lessonId: lesson.id,
        publicOnly: true,
        skillIds: lesson.skills.map((entry) => entry.skillId),
      }),
      loadLessonDataTables(lesson.id),
    ]);

  const course = lesson.homeChapter?.homeCourse;
  const place = { course, skill: lesson.skills[0]?.skill };

  return {
    inputs: {
      activityTemplates: describeActivityTemplates(
        spec.screens.flatMap((screen) => screen.activityTemplate ?? []),
      ),
      chapterLessons,
      chapterTitle: lesson.homeChapter?.title ?? lesson.title,
      country: getLessonCountry(place),
      courseTitle: course?.title ?? lesson.homeChapter?.title ?? lesson.title,
      data,
      exams: material.length > 0 ? [] : exams,
      heldBackDrafts: parseHeldBackDrafts(lesson.heldBackDrafts),
      language: lesson.language,
      level: lesson.level,
      material,
      ownerId: lesson.ownerId,
      practitioner: getLessonAudience(place) === "practitioner",
      setup: lesson.skills.some(({ skill }) => isSetupSkillIdentityKey(skill.identityKey)),
      shortAnswers,
      skillIds: matchSpecSkills({
        lessonSkills: lesson.skills.map((item) => item.skill),
        specSkills: spec.skills,
      }),
      sources,
      spec,
      usedSituations: [...new Set([...usedSituations.values()].flat())].slice(
        0,
        MAX_LESSON_SITUATIONS,
      ),
    },
    status: "ready",
  };
}

export async function loadLessonWritingInputs({
  lessonId,
  workflowRunId,
}: {
  lessonId: string;
  workflowRunId: string;
}): Promise<LessonWritingState> {
  const lesson = await findLessonToWrite(lessonId);

  if (lesson?.contentStatus !== "running" || lesson.contentRunId !== workflowRunId) {
    return { status: "notClaimed" };
  }

  return toWritingState(lesson);
}

export function toWritingContext(inputs: LessonWritingInputs): LessonWritingContext {
  return {
    activityTemplates: inputs.activityTemplates,
    chapterLessons: inputs.chapterLessons,
    chapterTitle: inputs.chapterTitle,
    country: inputs.country,
    courseTitle: inputs.courseTitle,
    data: inputs.data.length > 0 ? inputs.data : undefined,
    exams: inputs.exams,
    language: inputs.language,
    level: inputs.level,
    material: inputs.material.length > 0 ? formatMaterialPages(inputs.material) : undefined,
    practitioner: inputs.practitioner,
    setup: inputs.setup,
    shortAnswers: inputs.shortAnswers,
    sources: inputs.sources.length > 0 ? formatMaterialPages(inputs.sources) : undefined,
    spec: inputs.spec,
    thematicMaps: inputs.spec.screens.some((screen) => screen.visualKind === "map")
      ? formatThematicMapIds()
      : undefined,
    usedSituations: inputs.usedSituations,
  };
}

/** The context of a lesson written to `spec`, describing only the templates it uses. */
export function withLessonSpec(
  context: LessonWritingContext,
  spec: LessonSpec,
): LessonWritingContext {
  return {
    ...context,
    activityTemplates: describeActivityTemplates(
      spec.screens.flatMap((screen) => screen.activityTemplate ?? []),
    ),
    spec,
  };
}

/** The first write's context: the lesson to read, its instruments written after it publishes. */
export function toReadingContext(inputs: LessonWritingInputs): LessonWritingContext {
  return withLessonSpec(toWritingContext(inputs), toReadingSpec(inputs.spec));
}

/** Does not require a generation claim; use for reviewing already-published content. */
export async function loadPublishedLessonInputs(
  lessonId: string,
): Promise<LessonWritingInputs | null> {
  const lesson = await findLessonToWrite(lessonId);
  const state = lesson ? await toWritingState(lesson) : null;

  return state?.status === "ready" ? state.inputs : null;
}
