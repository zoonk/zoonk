import {
  type LessonSpec,
  type LessonSpecSkill,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import "server-only";
import { type ContentStage, type CourseLevel, type Skill, asc, db } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { loadCourseReadersKnow } from "../../../brands/written-courses/readers-know";
import { loadLessonLens } from "../../../profile/sayings/_utils/lesson-lens";
import { getContentOwner } from "../../_utils/content-organization";
import {
  type WriterActivityTemplate,
  describeActivityTemplates,
} from "../../activities/writer-templates";
import { getLessonAudience, getLessonCountry } from "../../content-country";
import { loadLessonDataTables } from "../../data-tables/load-data-tables";
import { type HeldBackDraft, parseHeldBackDrafts } from "../../generation/held-back-drafts";
import { lessonBank } from "../../items/question-bank";
import { loadUsedSituations } from "../../items/used-situations";
import { isPrivateScope, toPrivateTo } from "../../private-to";
import { type LessonWritingContext } from "../../quality/lesson-quality-gate";
import { formatThematicMapIds } from "../../quality/map-visuals";
import { getSiblingsChapterId } from "../../quick-lessons/quick-lesson-identity";
import { type MaterialPage, formatMaterialPages } from "../../sources/material-pages";
import { isFileLessonIdentityKey } from "../file-lesson-identity";
import { type ChapterLesson, loadChapterLessons } from "./chapter-lessons";
import { loadLessonExams, loadLessonShortAnswers } from "./lesson-exams";
import { getTeamName, loadLessonDocuments } from "./lesson-sources";
import { parseStoredLessonSpec } from "./stored-lesson-spec";

const MAX_LESSON_SITUATIONS = 32;

export type LessonWritingInputs = {
  lens?: LessonWritingContext["lens"];
  country: string | null;
  practitioner?: boolean;
  readersKnow?: string;
  activityTemplates: WriterActivityTemplate[];
  usedSituations?: string[];
  chapterLessons: ChapterLesson[];
  chapterTitle: string;
  courseTitle: string;
  data: NonNullable<LessonWritingContext["data"]>;
  exams: NonNullable<LessonWritingContext["exams"]>;
  fromSchoolFile: boolean;
  heldBackDrafts: HeldBackDraft[];
  /** Everyone's, so nothing in it is one learner's or one team's. */
  isShared: boolean;
  language: string;
  level: CourseLevel;
  skillIds: (string | null)[];
  spec: LessonSpec;
  material: MaterialPage[];
  ownerId: string | null;
  sources: MaterialPage[];
  shortAnswers: boolean;
  stage: ContentStage | null;
  team?: string;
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
  return db.query.lessons
    .findFirst({
      columns: { summary: false },
      where: { id: lessonId },
      with: {
        homeChapter: { with: { homeCourse: { with: { organization: true } } } },
        skills: { orderBy: (row) => [asc(row.createdAt), asc(row.skillId)], with: { skill: true } },
      },
    })
    .then((row) => row ?? null);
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

  const [
    { material, sources },
    chapterLessons,
    exams,
    shortAnswers,
    lens,
    usedSituations,
    data,
    readersKnow,
  ] = await Promise.all([
    loadLessonDocuments({ ...goalsOf, query: toMaterialQuery(spec) }),
    loadChapterLessons({
      chapterId: getSiblingsChapterId(lesson),
      lessonId: lesson.id,
      readers: toPrivateTo(lesson),
    }),
    loadLessonExams({ ...goalsOf, language: lesson.language }),
    loadLessonShortAnswers({ ...goalsOf, language: lesson.language }),
    loadLessonLens({ goalsOf, ownerId: lesson.ownerId }),
    loadUsedSituations({
      bank: lessonBank({ owner: getContentOwner(lesson), stage: lesson.stage }),
      includeMockReserve: true,
      lessonId: lesson.id,
      publicOnly: true,
      skillIds: lesson.skills.map((entry) => entry.skillId),
    }),
    loadLessonDataTables(lesson.id),
    loadCourseReadersKnow(goalsOf.courseId),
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
      fromSchoolFile: isFileLessonIdentityKey(lesson.identityKey),
      heldBackDrafts: parseHeldBackDrafts(lesson.heldBackDrafts),
      isShared: !isPrivateScope(lesson),
      language: lesson.language,
      lens,
      level: lesson.level,
      material,
      ownerId: lesson.ownerId,
      practitioner: getLessonAudience(place) === "practitioner",
      readersKnow,
      shortAnswers,
      skillIds: matchSpecSkills({
        lessonSkills: lesson.skills.map((item) => item.skill),
        specSkills: spec.skills,
      }),
      sources,
      spec,
      stage: lesson.stage,
      team: getTeamName({ course, lesson }),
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
    lens: inputs.lens,
    level: inputs.level,
    material: inputs.material.length > 0 ? formatMaterialPages(inputs.material) : undefined,
    practitioner: inputs.practitioner,
    readersKnow: inputs.readersKnow,
    shortAnswers: inputs.shortAnswers,
    sources: inputs.sources.length > 0 ? formatMaterialPages(inputs.sources) : undefined,
    spec: inputs.spec,
    team: inputs.team,
    thematicMaps: inputs.spec.screens.some(
      (screen) => screen.visualKind === "map" || screen.activityTemplate === "mapExplorer",
    )
      ? formatThematicMapIds()
      : undefined,
    usedSituations: inputs.usedSituations,
  };
}

/** Does not require a generation claim; use for reviewing already-published content. */
export async function loadPublishedLessonInputs(
  lessonId: string,
): Promise<LessonWritingInputs | null> {
  const lesson = await findLessonToWrite(lessonId);
  const state = lesson ? await toWritingState(lesson) : null;

  return state?.status === "ready" ? state.inputs : null;
}
