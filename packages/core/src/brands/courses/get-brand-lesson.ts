import "server-only";
import { type GenerationStatus, type ItemFormat, prisma } from "@zoonk/db";
import { type JsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { isSkillShared } from "../../content-fixes/_utils/shared-skill";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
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
import { readEarlierIds, readRowChanges } from "./_utils/screen-lineage";
import { type SavedAnswer } from "./saved-answer";

export type { LessonChange } from "./_utils/lesson-history";
export type { LessonIdea } from "./_utils/lesson-ideas";
export type { LessonScreen } from "./_utils/lesson-screens";

export type PracticeQuestion = {
  content: JsonObject;
  /** What this question's id was before new wording or answers made it another one. */
  earlierIds: string[];
  format: ItemFormat;
  /** Explanations our AI wrote for answers people typed, which nobody at the company reads. */
  hiddenExplanations: number;
  id: string;
  /** People type the answer, so a wrong one can be explained. */
  isTyped: boolean;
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

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const lesson = isUuid(lessonId)
    ? await prisma.lesson.findFirst({
        include: {
          chapters: { select: { chapter: { select: { _count: { select: { lessons: true } } } } } },
          homeChapter: {
            select: { homeCourse: { select: { archivedAt: true, id: true, title: true } } },
          },
          skills: {
            orderBy: [{ createdAt: "asc" }, { skillId: "asc" }],
            select: { skill: { select: { id: true, name: true } } },
          },
        },
        where: { id: lessonId, organizationId: reader.organizationId, ownerId: null },
      })
    : null;

  if (!lesson) {
    return { status: "notFound" };
  }

  const { organizationId: ownerId } = reader;
  const skills = lesson.skills.map(({ skill }) => skill);
  const skillIds = skills.map(({ id }) => id);

  const practiced = practicedWith({ organizationId: ownerId, skillIds });

  const [items, retired, otherWays, steps, topics] = await Promise.all([
    prisma.item.findMany({
      include: {
        answerExplanations: { orderBy: { id: "asc" } },
        mediaAsset: { select: { url: true } },
      },
      orderBy: [{ generatedAt: "asc" }, { id: "asc" }],
      where: { ...practiced, retiredAt: null },
    }),
    prisma.item.findMany({
      select: { id: true },
      where: { ...practiced, retiredAt: { not: null } },
    }),
    findOtherWays({ actor: reader, lessonId, skillIds }),
    findEditedSteps(lessonId),
    Promise.all(
      skills.map(async (skill) => ({
        ...skill,
        isShared: await isSkillShared(prisma, { organizationId: ownerId, skillId: skill.id }),
      })),
    ),
  ]);

  const itemIds = [...items, ...retired].map((item) => item.id);

  const [applied, rowChanges] = await Promise.all([
    readApplied({ itemIds, lessonId, organizationId: ownerId, skillIds }),
    readRowChanges({ itemIds, lessonId, organizationId: ownerId }),
  ]);

  const earlier = readEarlierIds({
    applied: rowChanges,
    ids: [...steps, ...items].map((row) => row.id),
  });

  const [history, screens] = await Promise.all([
    readHistory({ applied, organizationId: ownerId }),
    toScreens({ earlier, steps }),
  ]);

  const course = lesson.homeChapter?.homeCourse;

  return {
    lesson: {
      course: course && !course.archivedAt ? { id: course.id, title: course.title } : null,
      description: lesson.description,
      history,
      id: lesson.id,
      ideas: readIdeas(lesson.summary),
      isOnlyOne: lesson.chapters.some(({ chapter }) => chapter._count.lessons === 1),
      language: lesson.language,
      otherWays,
      questions: items.map(({ answerExplanations, content, format, id, mediaAsset }) => ({
        content: toContent(content),
        earlierIds: earlier.get(id) ?? [],
        format,
        id,
        isTyped: isTypedFormat(format),
        picture: mediaAsset && toWebFile(mediaAsset.url),
        ...toExplanations(answerExplanations),
      })),
      screens,
      title: lesson.title,
      topics,
      writing: lesson.contentStatus,
    },
    status: "ready",
    subscribed: reader.subscribed,
  };
}
