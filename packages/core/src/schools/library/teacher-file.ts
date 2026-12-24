import "server-only";
import { transcribeMaterial } from "@zoonk/ai/tasks/material/transcribe-material";
import { findFileTopics } from "@zoonk/ai/tasks/schools/find-file-topics";
import { type ContentStage } from "@zoonk/db/enums";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { normalizeString } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { keepFileLessons } from "../../library/lessons/keep-file-lessons";
import { withPageReadings } from "../../library/sources/_utils/page-readings";
import { parseDocument } from "../../library/sources/parse-document";
import { renderPdfPage } from "../../library/sources/render-pdf-page";
import { renderPhotoPage } from "../../library/sources/render-photo-page";
import { MAX_PASTED_TEXT_LENGTH, PDF_CONTENT_TYPE } from "../../library/sources/source-limits";
import { hasWords } from "../../library/sources/source-read-status";
import { returnTry, takeTry } from "../access/daily-tries";
import { askSchoolNow, changeSchool } from "../access/run-school-capability";
import { askAboutContent } from "../ai/ask-about-content";
import { defineSchoolTask, toTaskAnswer } from "../phone/define-school-task";
import { readName } from "../places/read-name";
import { type TeachingTrack } from "../teaching/list-teaching";
import { seeClassToPlan } from "../teaching/see-plan";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { pickStage } from "../work/old-enough";
import { listedItemSchema } from "./library-contract";
import { MOST_TOPICS, keepOwnLessons } from "./own-lessons";
import { listTrackItems, readTrackNow } from "./teaching-tracks";

/** More than a chapter, and enough to say what a file is about. */
const MOST_READ = 60_000;
/** Handwritten pages or a scan. A whole scanned book isn't somebody's own notes. */
const MOST_PAGES = 8;
/** For one class in one day, whoever teaches it. */
const MOST_A_DAY = 15;
/** Each asks for up to five lessons, and somebody pays for every one. */
const MOST_ASKED_A_DAY = 4;
const MAX_TITLE = 120;
const MAX_LINE = 300;

const forClass = z.strictObject({ classSubjectId: uuidSchema(), gradeKey: z.string() });

type ForClass = z.output<typeof forClass>;
type TeacherFile = { bytes: Uint8Array; contentType: string };

type Reason = "failed" | "noWords" | "tooLong" | "tooMany" | "tooYoung";
type Refused = { reason: Reason; status: "refused" } | { status: "notFound" | "signedOut" };

const fileTopicSchema = z.object({
  canDo: z.string(),
  item: listedItemSchema.pick({ code: true, id: true, title: true }).nullable(),
  title: z.string(),
});
export type FileTopic = z.output<typeof fileTopicSchema>;

const readFileSchema = z.object({
  text: z.string(),
  title: z.string(),
  topics: z.array(fileTopicSchema),
});

export type ReadTeacherFile = { data: z.output<typeof readFileSchema>; status: "ready" } | Refused;

const refused = (reason: Reason) => ({ reason, status: "refused" }) as const;

type Room = { language: string; stage: ContentStage | null; track: TeachingTrack };

/** The class it's for, when whoever asks teaches it, their school lets them, and somebody writes for that age. */
async function openRoom({
  classSubjectId,
  gradeKey,
}: ForClass): Promise<Refused | (Room & { status: "ready" })> {
  const [seen, track] = await Promise.all([
    askSchoolNow(seeClassToPlan, { classSubjectId, gradeKey }),
    readTrackNow({ classSubjectId, gradeKey }),
  ]);

  if (seen.status === "signedOut") {
    return { status: "signedOut" };
  }

  if (seen.status !== "ready" || !seen.data.asksAi || !track) {
    return { status: "notFound" };
  }

  const { age } = track;
  const stage = age === null ? undefined : pickStage(age);

  return stage === undefined
    ? refused("tooYoung")
    : { language: getTeachingLanguage(seen.data.languages), stage, status: "ready", track };
}

async function readPage({
  file: { bytes, contentType },
  index,
  schoolId,
}: {
  file: TeacherFile;
  index: number;
  schoolId: string;
}) {
  // PDF.js takes the bytes it's given for itself, and the next page needs them too.
  const image = await (contentType === PDF_CONTENT_TYPE
    ? renderPdfPage({ bytes: new Uint8Array(bytes), index })
    : renderPhotoPage({ bytes, contentType }));

  const read = image
    ? await askAboutContent({
        ask: () => transcribeMaterial({ analytics: { contentScope: "personal", schoolId }, image }),
        schoolId,
      })
    : null;

  return { index, text: read?.data.text ?? "" };
}

/** Its words, with a photo's and a scan's read by a model. */
async function readWords({
  file,
  schoolId,
}: {
  file: TeacherFile;
  schoolId: string;
}): Promise<{ status: "read"; text: string } | { status: "tooLong" }> {
  const { text, visualPages = [] } = await parseDocument({ ...file, forUpload: true });

  if (visualPages.length > MOST_PAGES) {
    return { status: "tooLong" };
  }

  const pages = await Promise.all(visualPages.map((index) => readPage({ file, index, schoolId })));
  const all = pages.length > 0 ? withPageReadings({ pages, text }) : (text ?? "");
  return { status: "read", text: all.replaceAll("\u0000", "").slice(0, MAX_PASTED_TEXT_LENGTH) };
}

function toWords(text: string): string {
  return normalizeString(text)
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

async function findTopics({ language, text, track }: Omit<Room, "stage"> & { text: string }) {
  const items = await listTrackItems(track);

  const read = (name: Record<string, string>) =>
    readName({ language, languages: [language], name });

  const { data } = await askAboutContent({
    ask: () =>
      findFileTopics({
        analytics: { contentScope: "personal", schoolId: track.schoolId },
        file: text.slice(0, MOST_READ),
        grade: read(track.gradeName),
        items: items.map(({ code, title }) => (code ? `${code} ${title}` : title)),
        language,
        subject: read(track.subjectName),
      }),
    schoolId: track.schoolId,
  });

  const words = toWords(text);
  const byTitle = new Map(data.topics.map((topic) => [toWords(topic.title), topic]));

  return {
    title: data.title.trim().slice(0, MAX_TITLE),
    // Only what the file really says: a topic whose words aren't in it was made up.
    topics: [...byTitle.values()]
      .filter(({ quote }) => words.includes(toWords(quote)))
      .slice(0, MOST_TOPICS)
      .map(({ canDo, item: at, title }) => {
        const item = at === null ? undefined : items[at - 1];

        return {
          canDo: canDo.slice(0, MAX_LINE),
          item: item ? { code: item.code, id: item.id, title: item.title } : null,
          title: title.slice(0, MAX_TITLE),
        };
      }),
  };
}

/**
 * What a teacher's own file could teach their class. Nothing is kept: the words go back to the page they
 * came from, and only `writeOwnLessons` saves them, once the teacher says they may use the file.
 */
export async function readTeacherFile({
  file,
  ...sent
}: ForClass & { file: TeacherFile }): Promise<ReadTeacherFile> {
  const room = await openRoom(forClass.parse(sent));

  if (room.status !== "ready") {
    return room;
  }

  // Counted by the ids we found, never as they were sent.
  const { classSubjectId, schoolId } = room.track;
  const taken = await takeTry({ key: `school-file:${classSubjectId}`, limit: MOST_A_DAY });

  if (!taken) {
    return refused("tooMany");
  }

  const { data, error } = await safeAsync(async () => {
    const words = await readWords({ file, schoolId });

    if (words.status !== "read") {
      return refused(words.status);
    }

    if (!hasWords(words.text)) {
      return refused("noWords");
    }

    const found = await findTopics({ ...room, text: words.text });
    return { data: { ...found, text: words.text }, status: "ready" as const };
  });

  if (error) {
    // Nothing came of it, so it doesn't count.
    await returnTry(taken);
    reportFailure("A teacher's file couldn't be read", { error: withoutPayload(error) });
    return refused("failed");
  }

  return data;
}

const writeSchema = forClass.extend({
  mayUse: z.literal(true),
  text: z.string().min(1).max(MAX_PASTED_TEXT_LENGTH),
  title: z.string().trim().min(1).max(MAX_TITLE),
  topics: z
    .array(
      z.strictObject({
        canDo: z.string().max(MAX_LINE),
        itemId: uuidSchema().nullable(),
        title: z.string().trim().min(1).max(MAX_TITLE),
      }),
    )
    .min(1)
    .max(MOST_TOPICS),
});
export type OwnLessonsToWrite = z.input<typeof writeSchema>;

/**
 * Asks for lessons from a teacher's own file, which only their school sees. The same lesson writer writes
 * them, from the file alone. The rows are made first and mean nothing until the school's own records name
 * them, in the change that also owes the writing.
 */
export async function writeOwnLessons(
  sent: unknown,
): Promise<Refused | { data: { lessonIds: string[] }; status: "ready" }> {
  const parsed = writeSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "notFound" };
  }

  const { classSubjectId, gradeKey, mayUse, text, title, topics } = parsed.data;
  const room = await openRoom({ classSubjectId, gradeKey });

  if (room.status !== "ready") {
    return room;
  }

  const { language, stage, track } = room;
  const { schoolId } = track;

  const taken = await takeTry({
    key: `school-file-lessons:${track.classSubjectId}`,
    limit: MOST_ASKED_A_DAY,
  });

  if (!taken) {
    return refused("tooMany");
  }

  const items = await listTrackItems(track);

  const ids = await keepFileLessons({
    language,
    organizationId: schoolId,
    stage,
    text,
    title,
    topics,
  });

  const lessons = topics.flatMap((topic, index) => {
    const id = ids[index];
    const itemId = items.find((item) => item.id === topic.itemId)?.id ?? null;
    return id ? [{ id, itemId, title: topic.title }] : [];
  });

  const kept = await changeSchool(keepOwnLessons, { classSubjectId, gradeKey, lessons, mayUse });

  // Asking again for what's already there, or for what was refused, costs nobody anything.
  if (kept.status !== "ready" || kept.data.added === 0) {
    await returnTry(taken);
  }

  if (kept.status === "ready") {
    return { data: { lessonIds: ids }, status: "ready" };
  }

  return kept.status === "signedOut" ? { status: "signedOut" } : { status: "notFound" };
}

export const sendTeacherFile = defineSchoolTask({
  files: "one",
  input: forClass,
  name: "sendTeacherFile",
  output: readFileSchema,
  run: async (asked, { files: [file] }) =>
    file
      ? toTaskAnswer(
          await readTeacherFile({ ...asked, file: { bytes: file.bytes, contentType: file.type } }),
        )
      : { status: "notFound" },
});

export const askForOwnLessons = defineSchoolTask({
  input: writeSchema,
  name: "askForOwnLessons",
  output: z.object({ lessonIds: z.array(z.string()) }),
  run: async (asked) => toTaskAnswer(await writeOwnLessons(asked)),
});
