import "server-only";
import { type GenerationStatus, type ItemFormat, asc, db } from "@zoonk/db";
import { type JsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { getCompanyReader } from "../../companies/get-company-reader";
import { toOriginId } from "../../content-fixes/_utils/origin-id";
import { isSkillShared } from "../../content-fixes/_utils/shared-skill";
import { type BrandRefusal } from "../_utils/brand-actor";
import { type DrawnDetail, readDrawnDetail } from "./_utils/drawn-detail";
import { type LessonChange, readApplied, readHistory } from "./_utils/lesson-history";
import { type LessonIdea, readIdeas } from "./_utils/lesson-ideas";
import {
  type LessonScreen,
  findEditedSteps,
  isTypedFormat,
  toContent,
  toExplanations,
  toScreens,
  toWebFile,
} from "./_utils/lesson-screens";
import { findOtherWays } from "./_utils/other-ways";
import { practicedWith } from "./_utils/practice-questions";
import { type SavedAnswer } from "./saved-answer";

export type { LessonChange } from "./_utils/lesson-history";
export type { DrawnDetail } from "./_utils/drawn-detail";
export type { LessonIdea } from "./_utils/lesson-ideas";
export type { LessonScreen } from "./_utils/lesson-screens";

export type PracticeQuestion = {
  content: JsonObject;
  format: ItemFormat;
  /** Explanations our AI wrote for answers people typed, which nobody at the company reads. */
  hiddenExplanations: number;
  id: string;
  /** People type the answer, so a wrong one can be explained. */
  isTyped: boolean;
  /** What it goes by once new wording or answers make it another one. */
  key: string;
  picture: string | null;
  savedAnswers: SavedAnswer[];
};

/** What the lesson teaches, as review and progress name it. */
export type LessonTopic = {
  id: string;
  /** Lessons that aren't the company's teach it too, so its name stays. */
  isShared: boolean;
  name: string;
};

export type BrandLessonDetail = {
  course: { id: string; title: string } | null;
  description: string;
  /** The drawing it's taught on, which its screens are changed with. */
  drawn: DrawnDetail | null;
  history: LessonChange[];
  id: string;
  /** Its chapter has no other lesson, so one goes with the other. */
  isOnlyOne: boolean;
  /** What the lesson teaches, in the order its map shows them. */
  ideas: LessonIdea[];
  /** What it's written in, which isn't always what its team reads the dashboard in. */
  language: string;
  /** Lessons that teach the same another way, to someone who missed it. */
  otherWays: { id: string; title: string }[];
  /** What practice and review ask about it, besides its own screens' questions. */
  questions: PracticeQuestion[];
  screens: LessonScreen[];
  title: string;
  topics: LessonTopic[];
  /** `running` while our AI writes it, when nobody else may. */
  writing: GenerationStatus;
};

/** One of the company's lessons as its team edits it: all it says, and what changed before. */
export async function getBrandLesson({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId?: string;
}): Promise<BrandRefusal | { lesson: BrandLessonDetail; status: "ready"; subscribed: boolean }> {
  "use cache: private";

  const editor = await getCompanyReader(organizationId);

  if (editor.status !== "ready") {
    return editor;
  }

  const lesson = isUuid(lessonId)
    ? await db.query.lessons.findFirst({
        where: { id: lessonId, organizationId: editor.organizationId, ownerId: { isNull: true } },
        with: {
          chapters: {
            columns: {},
            with: { chapter: { columns: {}, with: { lessons: { columns: { lessonId: true } } } } },
          },
          homeChapter: {
            columns: {},
            with: { homeCourse: { columns: { archivedAt: true, id: true, title: true } } },
          },
          skills: {
            columns: {},
            orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
            with: { skill: { columns: { id: true, name: true } } },
          },
        },
      })
    : null;

  if (!lesson) {
    return { status: "notFound" };
  }

  const { organizationId: ownerId } = editor;
  const skills = lesson.skills.map(({ skill }) => skill);
  const skillIds = skills.map(({ id }) => id);

  const practiced = practicedWith({ organizationId: ownerId, skillIds });

  const [items, retired, otherWays, steps, topics] = await Promise.all([
    db.query.items.findMany({
      orderBy: (row) => [asc(row.generatedAt), asc(row.id)],
      where: { ...practiced, retiredAt: { isNull: true } },
      with: {
        answerExplanations: { orderBy: { id: "asc" } },
        mediaAsset: { columns: { url: true } },
      },
    }),
    db.query.items.findMany({
      columns: { id: true },
      where: { ...practiced, retiredAt: { isNotNull: true } },
    }),
    findOtherWays({ actor: editor, lessonId, skillIds }),
    findEditedSteps(lessonId),
    Promise.all(
      skills.map(async (skill) => ({
        ...skill,
        isShared: await isSkillShared(db, { organizationId: ownerId, skillId: skill.id }),
      })),
    ),
  ]);

  const itemIds = [...items, ...retired].map((item) => item.id);

  const applied = await readApplied({ itemIds, lessonId, organizationId: ownerId, skillIds });

  const [history, screens, drawn] = await Promise.all([
    readHistory({ applied, editor }),
    toScreens(steps),
    readDrawnDetail(steps),
  ]);

  const course = lesson.homeChapter?.homeCourse;

  return {
    lesson: {
      course: course && !course.archivedAt ? { id: course.id, title: course.title } : null,
      description: lesson.description,
      drawn,
      history,
      id: lesson.id,
      ideas: readIdeas(lesson.summary),
      isOnlyOne: lesson.chapters.some(({ chapter }) => chapter.lessons.length === 1),
      language: lesson.language,
      otherWays,
      questions: items.map(({ answerExplanations, content, format, id, mediaAsset, originId }) => ({
        content: toContent(content),
        format,
        id,
        isTyped: isTypedFormat(format),
        key: toOriginId({ id, originId }),
        picture: mediaAsset && toWebFile(mediaAsset.url),
        ...toExplanations(answerExplanations),
      })),
      screens,
      title: lesson.title,
      topics,
      writing: lesson.contentStatus,
    },
    status: "ready",
    subscribed: editor.subscribed,
  };
}
