import "server-only";
import { draftLessonFromRecording } from "@zoonk/ai/tasks/brands/draft-lesson-from-recording";
import { NoStepsFoundError } from "@zoonk/ai/tasks/brands/drafted-lesson";
import { translateCompanyLesson } from "@zoonk/ai/tasks/brands/translate-company-lesson";
import { db, matching, tables } from "@zoonk/db";
import { type DraftAskProblem } from "@zoonk/db/enums";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { deleteSentFile, readSentFile } from "../attachments/_utils/sent-file";
import { findHold } from "../billing/holds";
import { findPageLesson } from "../lesson-drafts/_utils/find-page-lesson";
import { type LessonDraft } from "../lesson-drafts/draft-contract";
import { toAskWork } from "./_utils/ask-cost";
import { type Failure, fail, getAsk, readNames, toAnalytics } from "./_utils/ask-place";
import { type CourseWord, findCourseWords, saveCourseWords } from "./_utils/course-words";
import { findAsk } from "./_utils/draft-ask-row";
import { listLines, toTranslated } from "./_utils/draft-lines";
import { findProductWords } from "./_utils/find-product-words";
import { openFrames } from "./_utils/open-frames";
import { type RecordedSteps } from "./_utils/recorded-steps";
import { saveAskedDraft } from "./_utils/save-asked-draft";
import { draftReportSchema } from "./contract";

/** Internal workflow bridge: a run drafts one lesson with these, each call a step of its own. */

/** What the run is for, and what the company set aside for it. Null once nobody waits for it. */
export async function openDraftAsk(askId: string) {
  const [ask, hold] = await Promise.all([
    findAsk({ id: askId }),
    findHold({ id: toAskWork(askId), work: "system" }),
  ]);

  return ask?.state === "reading" ? { holdId: hold?.id ?? null, kind: ask.kind } : null;
}

/**
 * Whether the files and addresses an ask names are read. `false` while one still is: a file someone
 * just added is read on its own run.
 */
export async function areAskedDocumentsRead(askId: string): Promise<Failure | boolean> {
  const input = (await findAsk({ id: askId }))?.input;
  const ids = input && "documentIds" in input ? input.documentIds : [];

  const documents = await db.query.brandDocuments.findMany({
    columns: { state: true, title: true },
    where: { archivedAt: { isNull: true }, id: { in: ids } },
  });

  const failed = documents.find(({ state }) => state === "failed");

  return failed
    ? fail("unreadable", failed.title)
    : documents.every(({ state }) => state === "ready");
}

export async function readAskedRecording({
  askId,
  holdId,
}: {
  askId: string;
  holdId: string | null;
}): Promise<Failure | { status: "read" }> {
  const { ask, input } = await getAsk(askId, "recording");
  const { organizationId, framesUrl } = ask;

  const sent = framesUrl ? await readSentFile({ organizationId, pathname: framesUrl }) : null;
  const opened = sent && (await openFrames(sent));

  if (!opened) {
    return fail("unreadable");
  }

  const { company, product } = await readNames({ organizationId, productId: input.productId });

  const { data, error } = await safeAsync(() =>
    draftLessonFromRecording({
      analytics: toAnalytics(ask, holdId),
      ...opened,
      company,
      language: input.language,
      product,
      task: input.title.trim(),
    }),
  );

  if (error instanceof NoStepsFoundError) {
    return fail("noSteps");
  }

  if (error) {
    throw error;
  }

  const steps: RecordedSteps = { ...data.data, seconds: opened.seconds };

  await db
    .update(tables.brandDraftAsks)
    .set({ state: "cutting", steps })
    .where(matching.brandDraftAsks({ id: askId, state: "reading" }));

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return { status: "read" };
}

/** `said` has each of the course's `words` in its language. */
type InLanguage = { draft: LessonDraft; said: string[]; words: CourseWord[] };

export async function draftAskedLanguage({
  askId,
  holdId,
}: {
  askId: string;
  holdId: string | null;
}): Promise<Failure | ({ status: "drafted" } & InLanguage)> {
  const { ask, input } = await getAsk(askId, "language");
  const { organizationId } = ask;
  const lesson = await findPageLesson({ lessonId: input.lessonId, organizationId });

  if (!lesson?.draft) {
    return fail("unreadable");
  }

  const { draft } = lesson;
  const { language } = input;

  const [{ company }, productWords, words] = await Promise.all([
    readNames({ organizationId, productId: draft.productId }),
    findProductWords({ language, organizationId }),
    findCourseWords({ courseId: input.courseId, language, organizationId }),
  ]);

  const lines = listLines(draft);

  const { data } = await translateCompanyLesson({
    analytics: toAnalytics(ask, holdId),
    company,
    language,
    lines: [...lines, ...words],
    productWords,
  });

  const translated = toTranslated(draft, { language, texts: data.lines.slice(0, lines.length) });

  return {
    // In a course a lesson leads to the next one, in every language.
    draft: ask.lessonId ? { ...translated, action: { label: "", url: "" } } : translated,
    said: data.lines.slice(lines.length),
    status: "drafted",
    words,
  };
}

export async function saveDraftedLanguage({
  askId,
  drafted: { draft, said, words },
}: {
  askId: string;
  drafted: InLanguage;
}): Promise<void> {
  const { ask } = await getAsk(askId, "language");
  await saveCourseWords({ organizationId: ask.organizationId, said, words });
  await saveAskedDraft({ askId, draft });
}

/** Nobody is charged for it, and a company's one free draft is there to ask for again. */
export async function failDraftAsk({
  askId,
  problem,
  said = "",
}: {
  askId: string;
  problem: DraftAskProblem;
  /** What's wrong, in the material's own words. */
  said?: string;
}): Promise<void> {
  const [failed] = await db
    .update(tables.brandDraftAsks)
    .set({ problem, report: draftReportSchema.parse({ said }), state: "failed", steps: null })
    .where(matching.brandDraftAsks({ id: askId, state: { in: ["reading", "cutting"] } }))
    .returning({ organizationId: tables.brandDraftAsks.organizationId });

  if (failed) {
    revalidateCacheTags([brandTeamTag(failed.organizationId)]);
  }
}

/** The pictures of a recording were only for the model to look at. */
export async function deleteAskedFrames(askId: string): Promise<void> {
  const ask = await findAsk({ id: askId });

  if (!ask?.framesUrl) {
    return;
  }

  await deleteSentFile(ask.framesUrl);

  await db
    .update(tables.brandDraftAsks)
    .set({ framesUrl: null })
    .where(matching.brandDraftAsks({ id: askId }));
}
