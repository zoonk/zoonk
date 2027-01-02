import "server-only";
import { z } from "zod";
import { keepFileLessons } from "../../library/lessons/keep-file-lessons";
import { keepTopicLesson } from "../../library/lessons/keep-topic-lesson";
import { MAX_PASTED_TEXT_LENGTH } from "../../library/sources/source-limits";
import { returnTry, takeTry } from "../access/daily-tries";
import { changeSchool } from "../access/run-school-capability";
import { readName } from "../places/read-name";
import { type Refused, type Room, openRoom, refused } from "./file-room";
import { type AskedOfFile, MOST_TOPICS, keepOwnLessons } from "./own-lessons";
import { type SealedFile, openFile } from "./sealed-file";

/** For one class in one day, whoever teaches it. Each asks for up to five lessons, and somebody pays for them. */
const MOST_ASKED_A_DAY = 4;

const writeSchema = z.strictObject({
  /** They wrote the file or may use it. Asked only when something of it is really used. */
  mayUse: z.boolean(),
  /** Which topics, by their place in the list. */
  picked: z.array(z.int().min(0)).min(1).max(MOST_TOPICS),
  sealed: z.string(),
  text: z.string().min(1).max(MAX_PASTED_TEXT_LENGTH),
});
export type OwnLessonsToWrite = z.input<typeof writeSchema>;

type Topic = SealedFile["topics"][number];

/** The rows of what only this school gets, made from the file, in the order of its topics. */
async function keepOwn({
  file: { text, title },
  room: { language, stage, track },
  topics,
}: {
  file: { text: string; title: string };
  room: Room;
  topics: readonly Topic[];
}): Promise<AskedOfFile[]> {
  const own = topics.filter(({ kind }) => kind === "own");

  if (own.length === 0) {
    return [];
  }

  const ids = await keepFileLessons({
    language,
    organizationId: track.schoolId,
    stage,
    text,
    title: title || own[0]?.title || "",
    topics: own.map(({ canDo, title: name }) => ({ canDo, title: name })),
  });

  return own.flatMap(({ itemId, title: name }, index) => {
    const id = ids[index];
    return id ? [{ id, itemId, kind: "own" as const, title: name }] : [];
  });
}

/** What everyone gets, from the topic's name and never from the file. */
async function keepShared({
  room: { language, stage, track },
  topic: { itemId, kind, name },
}: {
  room: Room;
  topic: Topic;
}): Promise<AskedOfFile[]> {
  if (kind === "item" && itemId) {
    return [{ itemId, kind, language, stage, title: name }];
  }

  if (kind !== "topic") {
    return [];
  }

  const lessonId = await keepTopicLesson({
    language,
    name,
    stage,
    subject: {
      key: track.subjectKey,
      name: readName({ language, languages: [language], name: track.subjectName }),
    },
  });

  return [{ itemId, kind, lessonId, title: name }];
}

/**
 * Asks for the lessons a teacher picked from what `readTeacherFile` found. What anybody could teach is written for
 * everyone, by its name alone. What only the file can teach is written from it, and only their school sees it. The
 * rows are made first and mean nothing until the school's own records name them, in the change that also owes the
 * writing.
 */
export async function writeOwnLessons(
  sent: unknown,
): Promise<Refused | { data: { asked: number }; status: "ready" }> {
  const parsed = writeSchema.safeParse(sent);
  const file = parsed.success ? openFile(parsed.data.sealed) : null;

  if (!parsed.success || !file) {
    return { status: "notFound" };
  }

  const { mayUse, picked, text } = parsed.data;
  const { classSubjectId, gradeKey, title } = file;

  const topics = file.topics.filter(
    ({ kind }, index) => picked.includes(index) && kind !== "ready" && (mayUse || kind !== "own"),
  );

  const room = await openRoom({ classSubjectId, gradeKey });

  if (room.status !== "ready" || topics.length === 0) {
    return room.status === "ready" ? { status: "notFound" } : room;
  }

  const taken = await takeTry({
    key: `school-file-lessons:${room.track.classSubjectId}`,
    limit: MOST_ASKED_A_DAY,
  });

  if (!taken) {
    return refused("tooMany");
  }

  const asked = await Promise.all([
    keepOwn({ file: { text, title }, room, topics }),
    ...topics.map((topic) => keepShared({ room, topic })),
  ]);

  const lessons = asked.flat();
  const kept = await changeSchool(keepOwnLessons, { classSubjectId, gradeKey, lessons, mayUse });

  // Asking again for what's already there costs nobody anything. One that's refused left rows, so it counts.
  if (kept.status === "ready" && kept.data.added === 0) {
    await returnTry(taken);
  }

  if (kept.status === "ready") {
    return { data: { asked: lessons.length }, status: "ready" };
  }

  return kept.status === "signedOut" ? { status: "signedOut" } : { status: "notFound" };
}
