import "server-only";
import { and, not, prisma, related } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { getLocaleFromRequest } from "@zoonk/utils/locale-request";
import { markdownToPlainText } from "@zoonk/utils/markdown-text";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { headers } from "next/headers";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getLearnerModelCacheTag } from "../cache/tags";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import { type ContentOwner, LIBRARY_OWNER } from "../library/_utils/content-organization";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { companyBank } from "../library/items/question-bank";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import { ensureQuickLessons } from "../library/quick-lessons/quick-lessons";
import { SECOND_TAKE_KEY_WHERE } from "../library/second-takes/second-take-identity";
import { createSkill } from "../library/skills/create-skill";
import { getMistakeOwner, loadMistakeOwners } from "./_utils/mistake-owners";
import { mistakesOf, visibleMistakeWhere } from "./_utils/visible-mistake";
import { type MistakeLesson, findMistakeLessons, getMistakeLessonPlace } from "./mistake-lessons";
import { readMistakeReplay } from "./mistake-replay";
import { type MistakeSnapshot, readMistakeSnapshot } from "./mistake-snapshot";

const MAX_TOPIC_LENGTH = 120;

type AttemptContext = {
  studySession: { goal: { language: string } | null } | null;
  mockExam: { goal: { language: string } | null } | null;
  targetLanguage: string | null;
};

function topicName(question: string) {
  const text = markdownToPlainText(question) || question;
  const points = Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment);

  if (points.length <= MAX_TOPIC_LENGTH) {
    return text;
  }

  const prefix = points.slice(0, MAX_TOPIC_LENGTH - 1).join("");
  return `${prefix.replace(/\s+\S*$/u, "").trimEnd()}…`;
}

async function quickLesson(
  skillId: string,
  contentOwner: ContentOwner = LIBRARY_OWNER,
): Promise<MistakeLesson | null> {
  const lessons = await ensureQuickLessons({
    bank: companyBank(contentOwner),
    skillIds: [skillId],
  });

  const lesson = lessons.get(skillId);
  return lesson ? { id: lesson.lessonId, title: lesson.title } : null;
}

function snapshotDescription(saved: MistakeSnapshot) {
  return [
    saved.context,
    saved.set?.title,
    saved.set?.text,
    saved.set?.visual?.title,
    saved.set?.listening?.task,
    saved.image?.alt,
    saved.visual?.title,
    saved.question,
    saved.correctAnswer,
    saved.explanation,
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function lessonLanguage({
  attempt,
  original,
}: {
  attempt: AttemptContext | null;
  original?: string;
}) {
  const language =
    original ?? attempt?.studySession?.goal?.language ?? attempt?.mockExam?.goal?.language;

  if (language) {
    return language;
  }

  const requestHeaders = await headers();
  return getLocaleFromRequest({ acceptLanguage: requestHeaders.get("accept-language") });
}

async function lessonFromSnapshot({
  mistake,
  userId,
}: {
  mistake: { id: string; snapshot: unknown; attempt: AttemptContext | null };
  userId: string;
}) {
  const saved = readMistakeSnapshot(mistake.snapshot);

  if (!saved.question.trim()) {
    return null;
  }

  const replay = readMistakeReplay(mistake.snapshot);
  const source = replay?.kind === "lesson" ? replay.lesson : replay?.item;
  const language = await lessonLanguage({ attempt: mistake.attempt, original: source?.language });

  const { skill } = await createSkill(
    {
      description: snapshotDescription(saved),
      example: null,
      identityKey: scopeIdentityKey({ key: `mistake:${mistake.id}`, ownerId: userId }),
      language,
      level: replay?.kind === "lesson" ? replay.lesson.level : null,
      name: topicName(saved.question),
      ownerId: userId,
      provenance: {
        generatedAt: new Date(),
        model: "pending",
        promptVersion: "pending",
        runId: "pending",
      },
      targetLanguage:
        replay?.kind === "lesson"
          ? replay.lesson.targetLanguage
          : (mistake.attempt?.targetLanguage ?? null),
      teamId: null,
    },
    mistake.id,
  );

  return quickLesson(skill.id);
}

async function readyLesson(lesson: MistakeLesson, userId: string) {
  const row = await prisma.orm.public.Lesson.where({ id: lesson.id })
    .select("targetLanguage")
    .first();

  return {
    lesson: await inLearnerScript(lesson, {
      fresh: true,
      language: row?.targetLanguage ?? null,
      userId,
    }),
    status: "ready" as const,
  };
}

export async function openMistakeLesson(
  mistakeId: string,
): Promise<
  { status: "ready"; lesson: MistakeLesson } | { status: "notFound" } | { status: "unauthorized" }
> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  if (!uuidSchema().safeParse(mistakeId).success) {
    return { status: "notFound" };
  }

  const { userId } = learner;

  const mistake = await prisma.orm.public.Mistake.where(visibleMistakeWhere)
    .where(mistakesOf(learner))
    .where({ id: mistakeId })
    .select("id", "itemId", "skillId", "snapshot")
    .include("attempt", (attempts) =>
      attempts
        .select("targetLanguage")
        .include("mockExam", (mocks) =>
          mocks.select("id").include("goal", (goals) => goals.select("language")),
        )
        .include("studySession", (sessions) =>
          sessions.select("id").include("goal", (goals) => goals.select("language")),
        ),
    )
    .include("item", (items) => items.select("skillId"))
    .include("step", (steps) => steps.select("lessonId"))
    .first();

  if (!mistake) {
    return { status: "notFound" };
  }

  const place = getMistakeLessonPlace(mistake);
  const existing = await findMistakeLessons({ places: [place], userId });

  const taught = existing.get(mistake.id);

  if (taught) {
    return readyLesson(taught, userId);
  }

  const visible = libraryRowsVisibleTo(userId);

  const source = mistake.itemId
    ? await prisma.orm.public.Step.where(CURRENT_STEPS)
        .where({ itemId: mistake.itemId })
        .where((step, tools) =>
          step.lesson.some((lesson) =>
            and(
              visible(lesson),
              not(SECOND_TAKE_KEY_WHERE(lesson, tools)),
              lesson.setAsideAt.isNull(),
            ),
          ),
        )
        .orderBy((step) => step.id.asc())
        .select("id")
        .include("lesson", (lessons) => lessons.select("id", "title"))
        .first()
    : null;

  if (source) {
    return readyLesson(related(source.lesson), userId);
  }

  const skill = place.skillId
    ? await prisma.orm.public.Skill.where(libraryRowsVisibleTo(userId))
        .where({ id: place.skillId })
        .select("id")
        .first()
    : null;

  const owners = await loadMistakeOwners({ mistakeIds: [mistake.id], userId });

  const lesson =
    (skill && (await quickLesson(skill.id, getMistakeOwner(owners, mistake.id)))) ??
    (await lessonFromSnapshot({ mistake, userId }));

  if (!lesson) {
    return { status: "notFound" };
  }

  revalidateCacheTags([getLearnerModelCacheTag(userId)]);
  return readyLesson(lesson, userId);
}
