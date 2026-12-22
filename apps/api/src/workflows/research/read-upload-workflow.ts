import {
  type PublicReading,
  type UploadPage,
  type UploadReading,
  findOwedUpload,
  preparePublicReading,
  readUploadPage,
  saveUploadReading,
} from "@zoonk/core/library/sources/read-upload-pages";
import pLimit from "p-limit";
import { FatalError } from "workflow";
import { getRun } from "workflow/api";
import { startOnce } from "../_shared/run-token";
import { reportFromWorkflow } from "../_shared/workflow-report";

// Each in-flight transcription holds a page image. Leave room for other uploads on the instance.
const CONCURRENT_PAGES = 10;
const RENDER_TIMED_OUT = "PDF page rendering exceeded its time limit";

async function findOwedUploadStep(sourceId: string) {
  "use step";

  return findOwedUpload(sourceId);
}

async function readUploadPageStep(input: {
  holdId?: string;
  index: number;
  upload: UploadReading | PublicReading;
}): Promise<UploadPage> {
  "use step";

  const text = await readUploadPage(input);

  if (text === null) {
    throw new FatalError(RENDER_TIMED_OUT);
  }

  return { index: input.index, text };
}

async function saveUploadReadingStep(
  input: Parameters<typeof saveUploadReading>[0],
): Promise<boolean> {
  "use step";

  return saveUploadReading(input);
}

export function readPages(upload: UploadReading | PublicReading, holdId?: string) {
  const limit = pLimit(CONCURRENT_PAGES);

  // oxlint-disable-next-line zoonk/no-silent-catch -- A page that can't be read marks the upload failed, which the workflow reports once it saves.
  return Promise.allSettled(
    upload.indices.map((index) => limit(readUploadPageStep, { holdId, index, upload })),
  );
}

function uploadFailure({
  pages,
  rejected,
  timedOut,
}: {
  pages: number;
  rejected: unknown[];
  timedOut: number;
}): "noPages" | "pageUnreadable" | "renderTimedOut" {
  if (pages === 0) {
    return "noPages";
  }

  return timedOut === rejected.length ? "renderTimedOut" : "pageUnreadable";
}

async function readUploadWorkflow(sourceId: string): Promise<void> {
  "use workflow";

  const upload = await findOwedUploadStep(sourceId).catch(async (error: unknown) => {
    await saveUploadReadingStep({ failed: true, pages: [], sourceId });
    throw error;
  });

  if (!upload) {
    return;
  }

  const results = await readPages(upload);
  const rejected = results.filter((result) => result.status === "rejected");
  const failed = results.length === 0 || rejected.length > 0;

  const timedOut = rejected.filter(
    ({ reason }) => reason instanceof Error && reason.message === RENDER_TIMED_OUT,
  ).length;

  const saved = await saveUploadReadingStep({
    failed,
    pages: results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : [])),
    sourceId,
    updatedAt: upload.updatedAt,
  });

  // A save that lost to a newer upload, or to the learner removing it, failed nobody. A page's
  // error can quote the learner's file, so only its kind and the counts are reported.
  if (failed && saved) {
    await reportFromWorkflow("Reading an upload failed", {
      details: { failedPages: rejected.length, pages: results.length, timedOutPages: timedOut },
      tags: { "upload.failure": uploadFailure({ pages: results.length, rejected, timedOut }) },
    });
  }
}

export function startUploadReading(sourceId: string) {
  return startOnce(readUploadWorkflow, [sourceId], `source-reading:${sourceId}`);
}

async function readPublicPagesWorkflow(reading: PublicReading): Promise<UploadPage[]> {
  "use workflow";

  const results = await readPages(reading);
  const pages = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));

  if (pages.length < results.length) {
    await reportFromWorkflow("Reading a public PDF failed", {
      details: { failedPages: results.length - pages.length, pages: results.length },
    });
  }

  return pages;
}

export async function readPublicPages(input: Parameters<typeof preparePublicReading>[0]) {
  "use step";

  const reading = await preparePublicReading(input);

  const runId = await startOnce(
    readPublicPagesWorkflow,
    [reading],
    `public-scan:${input.contentHash}`,
  );

  return getRun<UploadPage[]>(runId).returnValue;
}
