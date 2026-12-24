import "server-only";
import { type GenerationStatus, type ItemFormat, and, prisma, related } from "@zoonk/db";
import { type JsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { toOriginId } from "../../content-fixes/_utils/origin-id";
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
import { type SavedAnswer } from "./saved-answer";

export type { LessonChange } from "./_utils/lesson-history";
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
    ? await prisma.orm.public.Lesson.where({
        id: lessonId,
        organizationId: reader.organizationId,
        ownerId: null,
      })
        .include("chapters", (places) =>
          places
            .select("chapterId")
            .include("chapter", (chapter) =>
              chapter.select("id").include("lessons", (lessons) => lessons.count()),
            ),
        )
        .include("homeChapter", (chapter) =>
          chapter
            .select("id")
            .include("homeCourse", (course) => course.select("archivedAt", "id", "title")),
        )
        .include("skills", (taught) =>
          taught
            .orderBy([(row) => row.createdAt.asc(), (row) => row.skillId.asc()])
            .select("skillId")
            .include("skill", (skill) => skill.select("id", "name")),
        )
        .first()
    : null;

  if (!lesson) {
    return { status: "notFound" };
  }

  const { organizationId: ownerId } = reader;
  const skills = lesson.skills.map(({ skill }) => related(skill));
  const skillIds = skills.map(({ id }) => id);

  const practiced = practicedWith({ organizationId: ownerId, skillIds });

  const [items, retired, otherWays, steps, topics] = await Promise.all([
    prisma.orm.public.Item.where(practiced)
      .where({ retiredAt: null })
      .orderBy([(item) => item.generatedAt.asc(), (item) => item.id.asc()])
      .include("answerExplanations", (answerExplanationsRows) =>
        answerExplanationsRows.orderBy((answerExplanationsRow) => answerExplanationsRow.id.asc()),
      )
      .include("mediaAsset", (mediaAssetRows) => mediaAssetRows.select("url"))
      .all(),
    prisma.orm.public.Item.where((item, tools) =>
      and(practiced(item, tools), item.retiredAt.isNotNull()),
    )
      .select("id")
      .all(),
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

  const applied = await readApplied({ itemIds, lessonId, organizationId: ownerId, skillIds });

  const [history, screens] = await Promise.all([
    readHistory({ applied, organizationId: ownerId }),
    toScreens(steps),
  ]);

  const course = lesson.homeChapter?.homeCourse;

  return {
    lesson: {
      course: course && !course.archivedAt ? { id: course.id, title: course.title } : null,
      description: lesson.description,
      history,
      id: lesson.id,
      ideas: readIdeas(lesson.summary),
      isOnlyOne: lesson.chapters.some(({ chapter }) => related(chapter).lessons === 1),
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
    subscribed: reader.subscribed,
  };
}
