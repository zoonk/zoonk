import { type LessonSpecParams } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import "server-only";
import { db, sameAs } from "@zoonk/db";
import { loadCourseReadersKnow } from "../../brands/problems/readers-know";
import { loadLessonLens } from "../../profile/sayings/_utils/lesson-lens";
import { readHouseWords } from "../../teams/company/house-words";
import { readTeamLessonBrief } from "../../teams/trainings/team-lesson-brief";
import { getContentOwner } from "../_utils/content-organization";
import { libraryRowsFor } from "../_utils/library-visibility";
import { listPlannerTemplates } from "../activities/writer-templates";
import { getLessonAudience, getLessonCountry } from "../content-country";
import { loadLessonDataTables } from "../data-tables/load-data-tables";
import { loadChapterLessons } from "../lessons/_utils/chapter-lessons";
import { loadLessonExams, loadLessonShortAnswers } from "../lessons/_utils/lesson-exams";
import { toLessonPromptContext } from "../lessons/_utils/lesson-prompt-context";
import { getTeamName, loadLessonDocuments } from "../lessons/_utils/lesson-sources";
import { getDeepeningAnchorId } from "../lessons/deepening-lesson-identity";
import { readLessonMapSentences } from "../lessons/lesson-map";
import { toPrivateTo } from "../private-to";
import { COURSE_PRODUCT_SELECT, toPromptProduct } from "../products/course-product";
import {
  getSiblingsChapterId,
  isQuickLessonIdentityKey,
} from "../quick-lessons/quick-lesson-identity";
import { getSecondTakeSkillId } from "../second-takes/second-take-identity";
import { findSecondTakeSource } from "../second-takes/second-take-source";
import { loadSecondTakeWrongAnswers } from "../second-takes/second-take-wrong-answers";
import { formatMaterialPages } from "../sources/material-pages";
import { type CurriculumScope } from "./curriculum-scope";

type SpecPrompt = Omit<LessonSpecParams, "analytics" | "model" | "reasoning" | "useFallback">;

export type LessonSpecInputs = {
  prompt: SpecPrompt;
  homeChapterId: string | null;
  scope: CurriculumScope;
};

async function loadSecondTakeSpecInputs({
  lesson,
  skill,
  skillId,
}: {
  lesson: Parameters<typeof getContentOwner>[0] & {
    language: string;
    targetLanguage: string | null;
  };
  skill: {
    audience: NonNullable<CurriculumScope["audience"]> | null;
    country: string | null;
    name: string;
  };
  skillId: string;
}): Promise<LessonSpecInputs | null> {
  const { language, ownerId, targetLanguage } = lesson;
  const { teamId } = toPrivateTo(lesson);

  const source = await findSecondTakeSource({
    contentOwner: getContentOwner(lesson),
    language,
    ownerId,
    skillId,
  });

  if (!source) {
    return null;
  }

  const chapter = source.homeChapter;
  const place = { course: chapter?.homeCourse, skill };
  const country = getLessonCountry(place);
  const audience = getLessonAudience(place);
  const wrongAnswers = await loadSecondTakeWrongAnswers({ lessonId: source.id, skillId });

  return {
    homeChapterId: null,
    prompt: {
      activityTemplates: listPlannerTemplates(),
      chapterTitle: chapter?.title ?? source.title,
      country,
      courseTitle: chapter?.homeCourse?.title ?? chapter?.title ?? source.title,
      isPrivate: lesson.visibility === "private",
      language,
      lessonCanDo: source.canDo ?? undefined,
      lessonDescription: source.description,
      lessonTitle: source.title,
      level: source.level,
      practitioner: audience === "practitioner",
      secondTake: { firstLessonMap: source.map, wrongAnswers },
      skills: [skill.name],
      targetLanguage,
    },
    scope: { audience, country, generalGoal: null, language, ownerId, targetLanguage, teamId },
  };
}

function readLessonForSpec(lessonId: string) {
  return db.query.lessons
    .findFirst({
      columns: { spec: false, summary: false },
      where: { id: lessonId },
      with: {
        homeChapter: {
          with: {
            homeCourse: {
              columns: { audience: true, country: true, id: true, title: true },
              with: { ...COURSE_PRODUCT_SELECT.with, organization: { columns: { name: true } } },
            },
          },
        },
        skills: {
          orderBy: { createdAt: "asc" },
          with: {
            skill: { columns: { audience: true, country: true, identityKey: true, name: true } },
          },
        },
      },
    })
    .then((row) => row ?? null);
}

type LessonForSpec = NonNullable<Awaited<ReturnType<typeof readLessonForSpec>>>;

function readSecondTakeSpec(lesson: LessonForSpec, skillId: string) {
  const skill = lesson.skills.find((link) => link.skillId === skillId)?.skill;
  return skill ? loadSecondTakeSpecInputs({ lesson, skill, skillId }) : null;
}

async function loadDeepeningSpecInputs({
  anchorId,
  lesson,
}: {
  anchorId: string;
  lesson: LessonForSpec;
}): Promise<LessonSpecInputs | null> {
  const { language, targetLanguage } = lesson;
  const readers = toPrivateTo(lesson);

  const anchor = await db.query.lessons.findFirst({
    columns: { canDo: true, description: true, summary: true, title: true },
    where: {
      ...libraryRowsFor(readers),
      id: anchorId,
      language,
      targetLanguage: sameAs(targetLanguage),
    },
    with: {
      homeChapter: {
        columns: { title: true },
        with: { homeCourse: { columns: { audience: true, country: true, title: true } } },
      },
    },
  });

  if (!anchor) {
    return null;
  }

  const chapter = anchor.homeChapter;
  const skills = lesson.skills.map(({ skill }) => skill.name);
  const place = { course: chapter?.homeCourse, skill: lesson.skills[0]?.skill };
  const country = getLessonCountry(place);
  const audience = getLessonAudience(place);

  return {
    homeChapterId: null,
    prompt: {
      activityTemplates: listPlannerTemplates(),
      chapterTitle: chapter?.title ?? skills.join(", "),
      country,
      courseTitle: chapter?.homeCourse?.title ?? skills.join(", "),
      deepening: {
        anchor: {
          canDo: anchor.canDo ?? undefined,
          description: anchor.description,
          ideas: readLessonMapSentences(anchor.summary),
          title: anchor.title,
        },
        objective: lesson.description,
      },
      isPrivate: true,
      language,
      lessonDescription: anchor.description,
      lessonTitle: anchor.title,
      level: lesson.level,
      practitioner: audience === "practitioner",
      skills,
      targetLanguage,
    },
    scope: { audience, country, generalGoal: null, language, targetLanguage, ...readers },
  };
}

export async function loadLessonSpecInputs(lessonId: string): Promise<LessonSpecInputs | null> {
  const lesson = await readLessonForSpec(lessonId);

  if (!lesson) {
    return null;
  }

  const secondTakeSkillId = getSecondTakeSkillId(lesson.identityKey);

  if (secondTakeSkillId) {
    const inputs = await readSecondTakeSpec(lesson, secondTakeSkillId);

    if (inputs) {
      return inputs;
    }

    // A merge can move the source between reads. Missing inputs would set the lesson aside.
    const moved = await readLessonForSpec(lessonId);
    const movedSkillId = moved && getSecondTakeSkillId(moved.identityKey);

    return moved && movedSkillId && movedSkillId !== secondTakeSkillId
      ? readSecondTakeSpec(moved, movedSkillId)
      : null;
  }

  const anchorId = getDeepeningAnchorId(lesson.identityKey);

  return anchorId ? loadDeepeningSpecInputs({ anchorId, lesson }) : loadOrdinarySpecInputs(lesson);
}

async function loadOrdinarySpecInputs(lesson: LessonForSpec): Promise<LessonSpecInputs> {
  const lessonId = lesson.id;
  const chapter = lesson.homeChapter;
  const place = { course: chapter?.homeCourse, skill: lesson.skills[0]?.skill };
  const country = getLessonCountry(place);
  const audience = getLessonAudience(place);
  const prompt = toLessonPromptContext(lesson);

  const goalsOf = {
    chapterId: lesson.homeChapterId,
    courseId: chapter?.homeCourse?.id ?? null,
    lessonId,
  };

  const [
    { material, sources },
    chapterLessons,
    exams,
    shortAnswers,
    lens,
    data,
    readersKnow,
    teamBrief,
    houseWords,
  ] = await Promise.all([
    loadLessonDocuments({
      ...goalsOf,
      query: [lesson.title, lesson.description, lesson.canDo, ...prompt.skills].join(" "),
    }),
    loadChapterLessons({
      chapterId: getSiblingsChapterId(lesson),
      lessonId,
      readers: toPrivateTo(lesson),
    }),
    loadLessonExams({ ...goalsOf, language: lesson.language }),
    loadLessonShortAnswers({ ...goalsOf, language: lesson.language }),
    loadLessonLens({ goalsOf, ownerId: lesson.ownerId }),
    loadLessonDataTables(lessonId),
    loadCourseReadersKnow(goalsOf.courseId),
    readTeamLessonBrief(lesson),
    readHouseWords(toPrivateTo(lesson).teamId),
  ]);

  return {
    homeChapterId: lesson.homeChapterId,
    prompt: {
      ...prompt,
      ...(teamBrief && { lessonDescription: `${prompt.lessonDescription}\n\n${teamBrief}` }),
      activityTemplates: listPlannerTemplates(),
      chapterLessons,
      chapterTitle: prompt.chapterTitle ?? lesson.title,
      country,
      data: data.length > 0 ? data : undefined,
      exams: material.length > 0 ? [] : exams,
      houseWords,
      lens,
      level: lesson.level,
      material: material.length > 0 ? formatMaterialPages(material) : undefined,
      practitioner: audience === "practitioner",
      product: chapter?.homeCourse ? toPromptProduct(chapter.homeCourse) : null,
      quick: isQuickLessonIdentityKey(lesson.identityKey),
      readersKnow,
      shortAnswers,
      sources: sources.length > 0 ? formatMaterialPages(sources) : undefined,
      targetLanguage: lesson.targetLanguage,
      team: getTeamName({ course: chapter?.homeCourse, lesson }),
    },
    scope: {
      audience,
      country,
      generalGoal: null,
      language: lesson.language,
      targetLanguage: lesson.targetLanguage,
      ...toPrivateTo(lesson),
    },
  };
}
