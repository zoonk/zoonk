import "server-only";
import { asc, db } from "@zoonk/db";
import { systemDb } from "../access/system-db";
import { type TeamLesson, findTwin } from "../languages/language-pair";
import { readLawLessonBrief } from "../required/_utils/law-lesson-brief";
import { readWaitedLessonId } from "../writing/waiting-lessons";
import { readLessonTexts } from "./points/lesson-text";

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
async function readFirstLanguage(
  lesson: TeamLesson,
): Promise<{ lost: string[]; text: string } | null> {
  const twin = await findTwin(lesson);
  const [text] = twin ? await readLessonTexts(db, [twin.id]) : [];
  return twin && text ? { lost: toList(twin.lost), text: `${text.title}\n${text.text}` } : null;
}

/**
 * The rules it was given to teach, what the law says where it's one of ours on a law, and in another language, the lesson it repeats. Null for any lesson that
 * isn't a team's.
 */
export async function readTeamLessonBrief(
  lesson: TeamLesson & { language: string },
): Promise<string | null> {
  const { homeChapter, identityKey, organizationId, ownerId } = lesson;

  if (!organizationId || ownerId || !homeChapter?.homeCourse) {
    return null;
  }

  const id = readWaitedLessonId({ identityKey, organizationId }) ?? lesson.id;

  const [{ gone, said }, twin] = await Promise.all([
    listRules({ id, organizationId }),
    readFirstLanguage(lesson),
  ]);

  const rules = [...said, ...(twin?.lost ?? [])];

  const parts = [
    readLawLessonBrief(lesson)?.brief,
    rules.length > 0 && [RULES, ...rules].join("\n"),
    gone.length > 0 && [GONE, ...gone].join("\n"),
    twin && [SAME_LESSON, twin.text].join("\n"),
  ].filter((part) => typeof part === "string");

  return parts.length > 0 ? parts.join("\n\n") : null;
}
