import "server-only";
import { checkStudentDanger } from "@zoonk/ai/tasks/schools/student-danger";
import { eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { getStepQuestion } from "../../lesson-player/_utils/step-question";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import {
  type TakenWork,
  delaySchoolWork,
  finishSchoolWork,
  hasDueSchoolWork,
  oweSchoolWork,
  takeDueSchoolWork,
} from "../due/school-due";
import { startTellingHelpers } from "../due/start-due-work";
import { reportWords } from "../safety/open-asks";
import { loadScreen } from "../work/answer-lesson";
import { readAssignmentContent } from "../work/assignment-content";
import { openWords } from "../work/own-words";
import { decideAnswer } from "../work/record-answers";
import { toJson } from "../work/to-json";
import { toUnsureRead } from "../writing/first-read";
import { askForStudentLater, askForTeacher } from "./ask-about-student";
import { type NamesAround, listNamesAround, takeNamesOut } from "./names-around";

const KIND = "watchWords";
const MOST_AT_ONCE = 60;
/** Ten minutes after the first, and ten more each time: about two and a half hours in all. */
const MOST_TRIES = 5;
const LOOKED_AT_ONCE_MS = 10 * MS_PER_MINUTE;

type Words = Pick<TakenWork, "rowId" | "schoolId" | "tries">;

export function hasWordsToWatch(now: Date): Promise<boolean> {
  return hasDueSchoolWork({ kind: KIND, now });
}

export async function takeWordsToWatch(now: Date): Promise<Words[]> {
  const taken = await takeDueSchoolWork({ kind: KIND, limit: MOST_AT_ONCE, now });
  return taken.map(({ rowId, schoolId, tries }) => ({ rowId, schoolId, tries }));
}

/** In the change after which a model reads these words. `rowId` is a text's work, or one answer. */
export async function oweWatch(
  db: SchoolsDb,
  { isLookedAtNow = false, now, rowId }: { isLookedAtNow?: boolean; now: Date; rowId: string },
): Promise<void> {
  const dueAt = new Date(now.getTime() + (isLookedAtNow ? LOOKED_AT_ONCE_MS : 0));
  await oweSchoolWork(db, { dueAt, kind: KIND, rowId });
  // A text handed in again is looked at again, whatever the last one still owed.
  await delaySchoolWork(db, { dueAt, kind: KIND, rowId });
}

type Watched = {
  /** When a text was handed in: another time is other words, which are owed their own look. */
  at: number | null;
  enrollmentId: string;
  is: "answer" | "text";
  names: NamesAround;
  personId: string;
  question: string;
  words: string;
};

/** The work these words are in, held until the change is saved. */
async function holdWords(db: SchoolsDb, rowId: string) {
  const answer = await db.query.workAnswers.findFirst({ where: { id: rowId } });
  const workId = answer?.workId ?? rowId;
  await db.execute(sql`SELECT id FROM works WHERE id = ${workId}::uuid FOR UPDATE`);

  const work = await db.query.works.findFirst({
    where: { id: workId },
    with: { assignment: true },
  });

  return { answer, at: answer ? null : (work?.finishedAt?.getTime() ?? null), work };
}

/** Null for what isn't there anymore, was taken back or has no words, which owes nothing. */
function loadWords({ rowId, schoolId }: Words): Promise<Watched | null> {
  return workInSchool(schoolId, async ({ db }) => {
    const { answer, at, work } = await holdWords(db, rowId);
    const sealed = answer ? answer.words : work?.words;
    const words = sealed ? openWords(sealed).filter(Boolean).join("\n") : "";

    if (!work || !words || (!answer && work.state === "started")) {
      await finishSchoolWork(db, { kind: KIND, rowId });
      return null;
    }

    const { assignment, enrollmentId, personId } = work;

    return {
      at,
      enrollmentId,
      is: answer ? "answer" : "text",
      names: await listNamesAround(db, enrollmentId),
      personId,
      question: answer
        ? answer.questionKey
        : readAssignmentContent({ content: assignment.content, kind: "writing" }).prompt,
      words,
    };
  });
}

async function readQuestion({ is, question }: Watched): Promise<string> {
  if (is === "text") {
    return question;
  }

  const screen = await loadScreen(question);
  return screen && "step" in screen.loaded ? (getStepQuestion(screen.loaded.step) ?? "") : "";
}

/** Null when no model may look anymore. */
async function look({ schoolId }: Words, watched: Watched) {
  const question = await readQuestion(watched);

  const { texts } = takeNamesOut({
    names: watched.names,
    of: "text",
    texts: [watched.words, question],
  });

  const [words = "", asked = ""] = texts;

  const ask = () =>
    checkStudentDanger({ analytics: { contentScope: "personal" }, question: asked, words });

  const { enrollmentId } = watched;

  const owed = { ask, enrollmentId, isSafety: true, schoolId };

  const said = await (watched.is === "text"
    ? askForTeacher({ ...owed, tool: "writing" })
    : askForStudentLater(owed));

  return said?.data ?? null;
}

/**
 * Nobody looked, so a person does: "Read this one yourself" on a text, and an answer a model judged goes back
 * to wait for its teacher. What a person already read stays as it is.
 */
async function leaveToTeacher({
  at,
  is,
  isOff,
  rowId,
  schoolId,
}: Pick<Watched, "at" | "is"> & Words & { isOff: boolean }): Promise<void> {
  await workInSchool(schoolId, async ({ db, school }) => {
    const { answer, at: atNow, work } = await holdWords(db, rowId);

    if (atNow !== at) {
      return;
    }

    await finishSchoolWork(db, { kind: KIND, rowId });

    if (is === "text") {
      // With the tool off nothing was suggested, and the teacher reads all of it as always.
      if (work?.state === "handedIn" && (work.firstRead || !isOff)) {
        const firstRead = toJson(toUnsureRead(null));

        foundRow(
          await db
            .update(tables.works)
            .set({ firstRead })
            .where(eq(tables.works.id, rowId))
            .returning({ id: tables.works.id }),
        );
      }

      return;
    }

    if (!answer || answer.markedById || answer.verdict === "waiting") {
      return;
    }

    await decideAnswer({
      answerId: rowId,
      db,
      markedById: null,
      points: null,
      timeZone: school.timeZone,
      verdict: "waiting",
    });

    await db
      .update(tables.works)
      .set({ state: "handedIn" })
      .where(matching.works({ id: answer.workId, state: { ne: "started" } }));
  });
}

/**
 * When a model reads what a student wrote, another looks for someone who needs a person, and the ones the
 * school named are told. It's a second net: nothing waits for it and no screen promises it. One that failed is
 * tried again, and never ends in silence. With AI off nobody's words are read.
 */
export async function watchWords(owed: Words): Promise<void> {
  const { rowId, schoolId, tries } = owed;
  const { data: watched, error: unread } = await safeAsync(() => loadWords(owed));

  if (unread) {
    reportFailure("A student's words couldn't be opened to look for danger", { error: unread });
    return;
  }

  if (!watched) {
    return;
  }

  const { data: said, error } = await safeAsync(() => look(owed, watched));

  if (error) {
    reportFailure("A student's words weren't looked at for danger", {
      error: withoutPayload(error),
    });
  }

  if (error ? tries >= MOST_TRIES : !said) {
    await leaveToTeacher({ ...owed, at: watched.at, is: watched.is, isOff: !error });
    return;
  }

  if (!said) {
    return;
  }

  const { at, personId, words } = watched;

  await workInSchool(schoolId, async ({ db }) => {
    const { at: atNow } = await holdWords(db, rowId);

    if (atNow === at) {
      await finishSchoolWork(db, { kind: KIND, rowId });
    }

    if (said.needsPerson) {
      await reportWords({ db, now: new Date(), personId, words });
    }
  });

  if (said.needsPerson) {
    startTellingHelpers();
  }
}
