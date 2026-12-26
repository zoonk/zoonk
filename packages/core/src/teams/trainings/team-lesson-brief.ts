import "server-only";
import { type Lesson, asc, db } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { findLanguagePair } from "../languages/language-pair";
import { readWaitedLessonId } from "../writing/waiting-lessons";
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

async function listRules({ id, organizationId }: { id: string; organizationId: string }) {
  const points = await systemDb(db, organizationId).query.teamsPoints.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { OR: [{ state: { in: ["open", "taught"] } }, { words: "" }], lessonId: id },
  });

  return {
    gone: toList(points.map(({ earlierWords }) => earlierWords)),
    said: toList(points.map(({ words }) => words)),
  };
}

/** The lesson it says again, and the rules it lost the last time it did. */
async function readFirstLanguage({
  courseId,
  id,
  organizationId,
}: {
  courseId: string;
  id: string;
  organizationId: string;
}): Promise<{ lost: string[]; text: string } | null> {
  const client = systemDb(db, organizationId);
  const edition = await client.query.teamsEditions.findFirst({ where: { courseId } });
  const trainingId = edition?.trainingId;

  const pair = trainingId
    ? await findLanguagePair(db, { courseId, organizationId, trainingId })
    : null;

  const place = pair?.other.lessons.findIndex((lesson) => lesson.id === id) ?? -1;
  const twin = pair?.first.lessons[place];

  if (!trainingId || !pair || !twin) {
    return null;
  }

  const [[text], lost] = await Promise.all([
    readLessonTexts(db, [twin.id]),
    client.query.teamsPoints.findMany({
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: { key: { in: pair.untold[id] ?? [] }, trainingId },
    }),
  ]);

  return text
    ? { lost: toList(lost.map(({ words }) => words)), text: `${text.title}\n${text.text}` }
    : null;
}

/**
 * The rules it was given to teach, and in another language, the lesson it repeats. Null for any lesson that
 * isn't a team's.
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

  const rules = [...said, ...(twin?.lost ?? [])];

  const parts = [
    rules.length > 0 && [RULES, ...rules].join("\n"),
    gone.length > 0 && [GONE, ...gone].join("\n"),
    twin && [SAME_LESSON, twin.text].join("\n"),
  ].filter((part) => typeof part === "string");

  return parts.length > 0 ? parts.join("\n\n") : null;
}
