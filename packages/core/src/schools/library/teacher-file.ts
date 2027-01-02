import "server-only";
import { transcribeMaterial } from "@zoonk/ai/tasks/material/transcribe-material";
import { isQuoted } from "@zoonk/ai/tasks/schools/file-topic-checks";
import { findFileTopics } from "@zoonk/ai/tasks/schools/find-file-topics";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { normalizeString } from "@zoonk/utils/string";
import { withPageReadings } from "../../library/sources/_utils/page-readings";
import { parseDocument } from "../../library/sources/parse-document";
import { renderPdfPage } from "../../library/sources/render-pdf-page";
import { renderPhotoPage } from "../../library/sources/render-photo-page";
import { MAX_PASTED_TEXT_LENGTH, PDF_CONTENT_TYPE } from "../../library/sources/source-limits";
import { hasWords } from "../../library/sources/source-read-status";
import { getSession } from "../../users/get-session";
import { returnTry, takeTry } from "../access/daily-tries";
import { askAboutContent } from "../ai/ask-about-content";
import { readName } from "../places/read-name";
import { type ForClass, type Refused, type Room, forClass, openRoom, refused } from "./file-room";
import { type NamedItem } from "./library-contract";
import { MOST_TOPICS } from "./own-lessons";
import { sealFile } from "./sealed-file";
import { sortFileTopics } from "./sort-file-topics";
import { listTrackItems } from "./teaching-tracks";

/** More than a chapter, and enough to say what a file is about. */
const MOST_READ = 60_000;
/** Handwritten pages or a scan. A whole scanned book isn't somebody's own notes. */
const MOST_PAGES = 8;
/** Files one teacher brings in a day, for all of their classes: a stop for a page that keeps sending. */
const MOST_A_DAY = 20;
/** What a long one costs to read, about. */
const FILE_USD = 0.04;
const MAX_TITLE = 120;
const MAX_LINE = 300;

type TeacherFile = { bytes: Uint8Array; contentType: string };

export type FileTopic = {
  canDo: string;
  /** `ready` opens now, `shared` is written for everyone, and `own` only for this school. */
  is: "own" | "ready" | "shared";
  item: NamedItem | null;
  lessons: { id: string; title: string }[];
  title: string;
};

export type ReadTeacherFile =
  | {
      data: {
        classId: string;
        /** What `writeOwnLessons` takes back, so nobody else decides what everyone's lesson is about. */
        sealed: string;
        text: string;
        title: string;
        topics: FileTopic[];
      };
      status: "ready";
    }
  | Refused;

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

async function findTopics({ language, stage, text, track }: Room & { text: string }) {
  const { classId, classSubjectId, gradeKey, schoolId } = track;
  const items = await listTrackItems(track);
  const file = text.slice(0, MOST_READ);

  const read = (name: Record<string, string>) =>
    readName({ language, languages: [language], name });

  const [grade, subject] = [read(track.gradeName), read(track.subjectName)];

  const answer = await askAboutContent({
    ask: () =>
      findFileTopics({
        analytics: { contentScope: "personal", schoolId },
        file,
        grade,
        items: items.map(({ code, title }) => (code ? `${code} ${title}` : title)),
        language,
        subject,
      }),
    forecastUsd: FILE_USD,
    schoolId,
  });

  if (!answer) {
    return null;
  }

  const { data } = answer;
  const byTitle = new Map(data.topics.map((topic) => [normalizeString(topic.title), topic]));

  const topics = await sortFileTopics({
    file,
    room: { grade, language, schoolId, stage, subject },
    // Only what the file really says: a topic whose words aren't in it was made up.
    topics: [...byTitle.values()]
      .filter(({ quote }) => isQuoted({ file, quote }))
      .slice(0, MOST_TOPICS)
      .map((topic) => ({
        ...topic,
        canDo: topic.canDo.slice(0, MAX_LINE),
        itemId: topic.item === null ? null : (items[topic.item - 1]?.id ?? null),
        title: topic.title.slice(0, MAX_TITLE),
      })),
  });

  const title = data.title.trim().slice(0, MAX_TITLE);

  return {
    classId,
    sealed: sealFile({
      classSubjectId,
      gradeKey,
      title,
      topics: topics.map(({ lessons: _lessons, ...topic }) => topic),
    }),
    title,
    topics: topics.map(({ canDo, itemId, kind, lessons, title: name }): FileTopic => {
      const item = items.find(({ id }) => id === itemId);

      return {
        canDo,
        is: kind === "item" || kind === "topic" ? "shared" : kind,
        item: item ? { code: item.code, id: item.id, title: item.title } : null,
        lessons,
        title: name,
      };
    }),
  };
}

/**
 * What a teacher's own file could teach their class, and which lessons already do. Nothing is kept: the words go
 * back to the page they came from, and only `writeOwnLessons` saves them, once the teacher says they may use the
 * file.
 */
export async function readTeacherFile({
  file,
  ...sent
}: ForClass & { file: TeacherFile }): Promise<ReadTeacherFile> {
  const [room, session] = await Promise.all([openRoom(forClass.parse(sent)), getSession()]);

  if (room.status !== "ready" || !session) {
    return room.status === "ready" ? { status: "signedOut" } : room;
  }

  const { schoolId } = room.track;
  const taken = await takeTry({ key: `school-file:${session.user.id}`, limit: MOST_A_DAY });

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

    // A trial with nothing left this month is like a school whose AI is off.
    return found
      ? { data: { ...found, text: words.text }, status: "ready" as const }
      : { status: "notFound" as const };
  });

  if (error) {
    // Nothing came of it, so it doesn't count.
    await returnTry(taken);
    reportFailure("A teacher's file couldn't be read", { error: withoutPayload(error) });
    return refused("failed");
  }

  return data;
}
