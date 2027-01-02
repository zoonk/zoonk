import { type LessonBriefParams } from "@zoonk/ai/tasks/drawn-lesson/lesson-brief";
import { type LessonSpecParams } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import "server-only";
import { type ContentStage, db, sameAs } from "@zoonk/db";
import { readHouseWords } from "../../teams/company/house-words";
import { readLawLessonBrief } from "../../teams/required/_utils/law-lesson-brief";
import { readTeamLessonBrief } from "../../teams/trainings/team-lesson-brief";
import { getContentOwner, isBrandLesson } from "../_utils/content-organization";
import { libraryRowsFor } from "../_utils/library-visibility";
import { listPlannerTemplates } from "../activities/writer-templates";
import { getLessonAudience, getLessonCountry } from "../content-country";
import { loadChapterLessons, loadLessonExamples } from "../lessons/_utils/chapter-lessons";
import { toLessonPromptContext } from "../lessons/_utils/lesson-prompt-context";
import { getTeamName } from "../lessons/_utils/lesson-sources";
import { parseStoredLessonSpec } from "../lessons/_utils/stored-lesson-spec";
import { getDeepeningAnchorId } from "../lessons/deepening-lesson-identity";
import { isFileLessonIdentityKey } from "../lessons/file-lesson-identity";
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
import { type CurriculumScope } from "./curriculum-scope";
import { loadLessonSurroundings, outsideChapters } from "./lesson-surroundings";

type SpecPrompt = Omit<LessonSpecParams, "analytics" | "model" | "reasoning" | "useFallback"> &
  Pick<LessonBriefParams, "houseWords" | "team">;

export type LessonSpecInputs = {
  /** A lesson of a company's page, which its people change line by line. */
  forBrand: boolean;
  fromSchoolFile: boolean;
  prompt: SpecPrompt;
  homeChapterId: string | null;
  scope: CurriculumScope;
  /** The age it's written for. Null for teens and adults. */
  stage: ContentStage | null;
};

async function loadSecondTakeSpecInputs({
  lesson,
  skill,
  skillId,
}: {
  lesson: Parameters<typeof getContentOwner>[0] & {
    id: string;
    identityKey: string;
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
    orUnwritten: true,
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

  const [examples, surroundings, wrongAnswers] = await Promise.all([
    loadLessonExamples(source.id),
    loadLessonSurroundings({
      documentsOf: {
        chapterId: source.homeChapterId,
        courseId: chapter?.homeCourse?.id ?? null,
        lessonId: source.id,
      },
      goalsOf: outsideChapters(lesson.id),
      lesson,
      query: [source.title, source.description, source.canDo, skill.name].join(" "),
    }),
    loadSecondTakeWrongAnswers({ lessonId: source.id, skillId }),
  ]);

  return {
    forBrand: isBrandLesson({ chapter, lesson }),
    fromSchoolFile: isFileLessonIdentityKey(lesson.identityKey),
    homeChapterId: null,
    prompt: {
      ...surroundings,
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
      product: chapter?.homeCourse ? toPromptProduct(chapter.homeCourse) : null,
      secondTake: {
        examples,
        facts: parseStoredLessonSpec(source.spec)?.brief?.facts ?? [],
        firstLessonMap: source.map,
        wrongAnswers,
      },
      skills: [skill.name],
      targetLanguage,
      team: getTeamName({ course: chapter?.homeCourse, lesson }),
    },
    scope: { audience, country, generalGoal: null, language, ownerId, targetLanguage, teamId },
    stage: null,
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
              with: {
                ...COURSE_PRODUCT_SELECT.with,
                organization: { columns: { kind: true, name: true } },
              },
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
        with: {
          homeCourse: {
            columns: { audience: true, country: true, title: true },
            with: { ...COURSE_PRODUCT_SELECT.with, organization: { columns: { kind: true } } },
          },
        },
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

  const [examples, surroundings] = await Promise.all([
    loadLessonExamples(anchorId),
    loadLessonSurroundings({
      goalsOf: outsideChapters(lesson.id),
      lesson,
      query: [lesson.description, anchor.title, ...skills].join(" "),
    }),
  ]);

  return {
    forBrand: isBrandLesson({ chapter, lesson }),
    fromSchoolFile: isFileLessonIdentityKey(lesson.identityKey),
    homeChapterId: null,
    prompt: {
      ...surroundings,
      activityTemplates: listPlannerTemplates(),
      chapterTitle: chapter?.title ?? skills.join(", "),
      country,
      courseTitle: chapter?.homeCourse?.title ?? skills.join(", "),
      deepening: {
        anchor: {
          canDo: anchor.canDo ?? undefined,
          description: anchor.description,
          examples,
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
      product: chapter?.homeCourse ? toPromptProduct(chapter.homeCourse) : null,
      skills,
      targetLanguage,
    },
    scope: { audience, country, generalGoal: null, language, targetLanguage, ...readers },
    stage: lesson.stage,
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

  const [chapterLessons, surroundings, teamBrief, houseWords] = await Promise.all([
    loadChapterLessons({
      chapterId: getSiblingsChapterId(lesson),
      lessonId,
      readers: toPrivateTo(lesson),
    }),
    loadLessonSurroundings({
      goalsOf,
      lesson,
      query: [lesson.title, lesson.description, lesson.canDo, ...prompt.skills].join(" "),
    }),
    readTeamLessonBrief(lesson),
    readHouseWords(toPrivateTo(lesson).teamId),
  ]);

  return {
    forBrand: isBrandLesson({ chapter, lesson }),
    fromSchoolFile: isFileLessonIdentityKey(lesson.identityKey),
    homeChapterId: lesson.homeChapterId,
    prompt: {
      ...prompt,
      ...(teamBrief && { lessonDescription: `${prompt.lessonDescription}\n\n${teamBrief}` }),
      ...surroundings,
      activityTemplates: listPlannerTemplates(),
      chapterLessons,
      chapterTitle: prompt.chapterTitle ?? lesson.title,
      country,
      houseWords,
      level: lesson.level,
      practitioner: audience === "practitioner",
      product: chapter?.homeCourse ? toPromptProduct(chapter.homeCourse) : null,
      quick: isQuickLessonIdentityKey(lesson.identityKey),
      sources: readLawLessonBrief(lesson)?.sources ?? surroundings.sources,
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
    stage: lesson.stage,
  };
}
