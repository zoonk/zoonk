import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import {
  type PageLesson,
  draftLessonFromPage,
} from "@zoonk/ai/tasks/brands/draft-lesson-from-page";
import { draftLessonFromRecording } from "@zoonk/ai/tasks/brands/draft-lesson-from-recording";
import { NoStepsFoundError } from "@zoonk/ai/tasks/brands/drafted-lesson";
import { translateCompanyLesson } from "@zoonk/ai/tasks/brands/translate-company-lesson";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { type DraftAskProblem } from "@zoonk/db/enums";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { readUploadedBlob } from "../../library/sources/upload-blob";
import { deleteSentFile, readSentFile } from "../attachments/_utils/sent-file";
import { storeAttachment } from "../attachments/_utils/store-attachment";
import { findHold } from "../billing/holds";
import { findPageLesson } from "../lesson-drafts/_utils/find-page-lesson";
import { type LessonDraft } from "../lesson-drafts/draft-contract";
import { toAskWork } from "./_utils/ask-cost";
import { type AskRow, findAsk } from "./_utils/draft-ask-row";
import { listLines, withLines } from "./_utils/draft-lines";
import { findProductWords } from "./_utils/find-product-words";
import { readRecordingSeconds } from "./_utils/read-recording";
import { type RecordedSteps } from "./_utils/recorded-steps";
import { saveAskedDraft } from "./_utils/save-asked-draft";
import { toDraft } from "./_utils/to-draft";
import { type DraftAskInput } from "./contract";
import { readHelpPage } from "./read-help-page";

/** Internal workflow bridge: a run drafts one lesson with these, each call a step of its own. */

type Failure = { problem: DraftAskProblem; status: "failed" };
type InputOf<Kind extends DraftAskInput["kind"]> = Extract<DraftAskInput, { kind: Kind }>;

function isFor<Kind extends DraftAskInput["kind"]>(
  input: DraftAskInput,
  kind: Kind,
): input is InputOf<Kind> {
  return input.kind === kind;
}

const fail = (problem: DraftAskProblem): Failure => ({ problem, status: "failed" });

async function getAsk<Kind extends DraftAskInput["kind"]>(askId: string, kind: Kind) {
  const ask = foundRow(await findAsk({ id: askId }));
  const { input } = ask;

  if (!isFor(input, kind)) {
    throw new Error(`Ask ${askId} isn't for a ${kind}`);
  }

  return { ask, input };
}

/** What the run is for, and what the company set aside for it. Null once nobody waits for it. */
export async function openDraftAsk(askId: string) {
  const [ask, hold] = await Promise.all([
    findAsk({ id: askId }),
    findHold({ id: toAskWork(askId), work: "system" }),
  ]);

  return ask?.state === "reading" ? { holdId: hold?.id ?? null, kind: ask.kind } : null;
}

/** A company's recording and its unpublished words stay with providers that never train on them. */
function toAnalytics({ askedById }: AskRow, holdId: string | null): AiGenerationContext {
  return {
    contentScope: "personal",
    ...(askedById && { distinctId: askedById }),
    ...(holdId && { holdId }),
  };
}

async function readNames({
  organizationId,
  productId,
}: {
  organizationId: string;
  productId: string | null;
}) {
  const [organization, product] = await Promise.all([
    db.query.organizations.findFirst({ columns: { name: true }, where: { id: organizationId } }),
    productId
      ? db.query.products.findFirst({
          columns: { name: true, website: true },
          where: { id: productId, organizationId },
        })
      : undefined,
  ]);

  const company = foundRow(organization).name;
  return { company, product: product?.name ?? company, website: product?.website ?? null };
}

/** Finds the steps in the recording, for the device that has it to cut their pictures. */
export async function readAskedRecording({
  askId,
  holdId,
}: {
  askId: string;
  holdId: string | null;
}): Promise<Failure | { status: "read" }> {
  const { ask, input } = await getAsk(askId, "recording");
  const { organizationId, recordingUrl } = ask;

  const recording = recordingUrl
    ? await readSentFile({ organizationId, pathname: recordingUrl })
    : null;

  const seconds = recording && (await readRecordingSeconds(recording));

  if (!recording || !seconds) {
    return fail("unreadable");
  }

  const { company, product } = await readNames({ organizationId, productId: input.productId });

  const { data, error } = await safeAsync(() =>
    draftLessonFromRecording({
      analytics: toAnalytics(ask, holdId),
      company,
      language: input.language,
      product,
      recording: {
        data: recording,
        mediaType: recordingUrl?.endsWith(".webm") ? "video/webm" : "video/mp4",
      },
      seconds,
    }),
  );

  if (error instanceof NoStepsFoundError) {
    return fail("noSteps");
  }

  if (error) {
    throw error;
  }

  const steps: RecordedSteps = { ...data.data, seconds };

  await db
    .update(tables.brandDraftAsks)
    .set({ state: "cutting", steps })
    .where(matching.brandDraftAsks({ id: askId, state: "reading" }));

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return { status: "read" };
}

export type AskedPage = { pictureIds: string[]; status: "read"; text: string };

/** Opens the help page and keeps its pictures, private, as the company's own. */
export async function readAskedPage(askId: string): Promise<AskedPage | Failure> {
  const { ask, input } = await getAsk(askId, "page");
  const { askedById: userId, organizationId } = ask;

  // Whoever pressed deleted their account, so nobody waits for it and the pictures would be nobody's.
  if (!userId) {
    return fail("broke");
  }

  const page = await readHelpPage({
    keep: async (picture) => {
      const stored = await storeAttachment({ actor: { organizationId, userId }, picture });
      return stored && "id" in stored ? stored.id : null;
    },
    url: input.url,
  });

  if (!page) {
    return fail("unreadable");
  }

  return page.pictures.length === 0
    ? fail("noPictures")
    : { pictureIds: page.pictures, status: "read", text: page.text };
}

/** The page's pictures as the lesson will show them, so a ring lands where the model saw it. */
async function openPictures({
  organizationId,
  pictureIds,
}: {
  organizationId: string;
  pictureIds: readonly string[];
}) {
  const rows = await db.query.brandAttachments.findMany({
    columns: { id: true, url: true },
    where: { id: { in: [...pictureIds] }, organizationId },
  });

  const urls = new Map(rows.map(({ id, url }) => [id, url]));

  return Promise.all(
    pictureIds.map(async (id) => {
      const { bytes: data, contentType: mediaType } = foundRow(
        await readUploadedBlob(urls.get(id) ?? ""),
      );

      return { data, mediaType };
    }),
  );
}

export async function draftAskedPage({
  askId,
  holdId,
  page: { pictureIds, text },
}: {
  askId: string;
  holdId: string | null;
  page: AskedPage;
}): Promise<Failure | { lesson: PageLesson; status: "drafted" }> {
  const { ask, input } = await getAsk(askId, "page");
  const { organizationId } = ask;

  const [{ company, product }, pictures] = await Promise.all([
    readNames({ organizationId, productId: input.productId }),
    openPictures({ organizationId, pictureIds }),
  ]);

  const { data, error } = await safeAsync(() =>
    draftLessonFromPage({
      analytics: toAnalytics(ask, holdId),
      company,
      language: input.language,
      page: text,
      pictures,
      product,
    }),
  );

  if (error instanceof NoStepsFoundError) {
    return fail("noSteps");
  }

  if (error) {
    throw error;
  }

  return { lesson: data.data, status: "drafted" };
}

export async function saveDraftedPage({
  askId,
  lesson,
  pictureIds,
}: {
  askId: string;
  lesson: PageLesson;
  pictureIds: readonly string[];
}): Promise<void> {
  const { ask, input } = await getAsk(askId, "page");

  const { website } = await readNames({
    organizationId: ask.organizationId,
    productId: input.productId,
  });

  const draft = toDraft({
    ...lesson,
    place: input,
    screens: lesson.screens.map(({ picture, ...screen }) => ({
      ...screen,
      pictureId: pictureIds[picture] ?? null,
    })),
    website,
  });

  await saveAskedDraft({ askId, draft });
}

/** The lesson as it's published, saying the same in another of its page's languages. */
export async function draftAskedLanguage({
  askId,
  holdId,
}: {
  askId: string;
  holdId: string | null;
}): Promise<Failure | { draft: LessonDraft; status: "drafted" }> {
  const { ask, input } = await getAsk(askId, "language");
  const { organizationId } = ask;
  const lesson = await findPageLesson({ lessonId: input.lessonId, organizationId });

  if (!lesson?.draft) {
    return fail("unreadable");
  }

  const { draft } = lesson;
  const { language } = input;

  const [{ company }, productWords] = await Promise.all([
    readNames({ organizationId, productId: draft.productId }),
    findProductWords({ language, organizationId }),
  ]);

  const { data } = await translateCompanyLesson({
    analytics: toAnalytics(ask, holdId),
    company,
    language,
    lines: listLines(draft),
    productWords,
  });

  return { draft: { ...withLines(draft, data.lines), language }, status: "drafted" };
}

export async function saveDraftedLanguage(input: {
  askId: string;
  draft: LessonDraft;
}): Promise<void> {
  await saveAskedDraft(input);
}

/** Nobody is charged for it, and a company's one free draft is there to ask for again. */
export async function failDraftAsk({
  askId,
  problem,
}: {
  askId: string;
  problem: DraftAskProblem;
}): Promise<void> {
  const [failed] = await db
    .update(tables.brandDraftAsks)
    .set({ problem, state: "failed", steps: null })
    .where(matching.brandDraftAsks({ id: askId, state: { in: ["reading", "cutting"] } }))
    .returning({ organizationId: tables.brandDraftAsks.organizationId });

  if (failed) {
    revalidateCacheTags([brandTeamTag(failed.organizationId)]);
  }
}

/** The small copy was only for the model to watch. */
export async function deleteAskedRecording(askId: string): Promise<void> {
  const ask = await findAsk({ id: askId });

  if (!ask?.recordingUrl) {
    return;
  }

  await deleteSentFile(ask.recordingUrl);

  await db
    .update(tables.brandDraftAsks)
    .set({ recordingUrl: null })
    .where(matching.brandDraftAsks({ id: askId }));
}
