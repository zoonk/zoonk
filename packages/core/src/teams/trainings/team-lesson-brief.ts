import "server-only";
import { type Lesson, prisma } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { readWaitedLessonId } from "../writing/waiting-lessons";
import { findTeachableCourse } from "./find-teachable-course";
import { readLessonTexts } from "./points/lesson-text";

type TeamLesson = Pick<Lesson, "id" | "identityKey" | "organizationId" | "ownerId"> & {
  homeChapter: { homeCourse: { id: string } | null } | null;
};

const RULES = "It has to say each of these, with its number, its condition and its exception:";

const SAME_LESSON =
  "This is the same lesson as one that's already written in another language. Teach exactly what it teaches, screen by screen: the same facts, numbers, cases, questions and right answers, in words somebody at work would use. All of it, in its own language:";

const GONE =
  "The company doesn't do these anymore. Nothing in the lesson says or implies them, not even as what used to be:";

function toList(rules: readonly (string | null)[]): string[] {
  return rules.flatMap((words) => (words ? [`- ${words.replaceAll(/\s+/gu, " ")}`] : []));
}

/**
 * The rules somebody wants in this lesson, or that it was seen to teach and has to keep teaching, and what its
 * document said before it changed.
 */
async function listRules({ id, organizationId }: { id: string; organizationId: string }) {
  const points = await systemDb(prisma, organizationId).teamsPoint.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: { OR: [{ state: { in: ["open", "taught"] } }, { words: "" }], lessonId: id },
  });

  return {
    gone: toList(points.map(({ earlierWords }) => earlierWords)),
    said: toList(points.map(({ words }) => words)),
  };
}

/** The lesson at the same place in the training's first language, whole. */
async function readFirstLanguage({
  courseId,
  id,
  organizationId,
}: {
  courseId: string;
  id: string;
  organizationId: string;
}): Promise<string | null> {
  const db = systemDb(prisma, organizationId);
  const edition = await db.teamsEdition.findFirst({ where: { courseId } });

  const first =
    edition &&
    (await db.teamsEdition.findFirst({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      where: { trainingId: edition.trainingId },
    }));

  if (!first || first.courseId === courseId) {
    return null;
  }

  const [here, there] = await Promise.all(
    [courseId, first.courseId].map((asked) =>
      findTeachableCourse(prisma, { courseId: asked, organizationId }),
    ),
  );

  const place = here?.lessons.findIndex((lesson) => lesson.id === id) ?? -1;
  const twin = there?.lessons[place];
  const [text] = twin ? await readLessonTexts(prisma, [twin.id]) : [];
  return text ? `${text.title}\n${text.text}` : null;
}

/**
 * What else the writer of a team's lesson is told: the rules it was given to teach, and in another language, the
 * lesson it repeats. Null for any other lesson.
 */
export async function readTeamLessonBrief({
  homeChapter,
  id: writtenId,
  identityKey,
  organizationId,
  ownerId,
}: TeamLesson): Promise<string | null> {
  const courseId = homeChapter?.homeCourse?.id;

  if (!organizationId || ownerId || !courseId) {
    return null;
  }

  const id = readWaitedLessonId({ identityKey, organizationId }) ?? writtenId;

  const [{ gone, said }, twin] = await Promise.all([
    listRules({ id, organizationId }),
    readFirstLanguage({ courseId, id, organizationId }),
  ]);

  const parts = [
    said.length > 0 && [RULES, ...said].join("\n"),
    gone.length > 0 && [GONE, ...gone].join("\n"),
    twin && [SAME_LESSON, twin].join("\n"),
  ].filter((part) => typeof part === "string");

  return parts.length > 0 ? parts.join("\n\n") : null;
}
