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

type FailedPages = {
  details: { failedPages: number; pages: number; timedOutPages: number };
  tags: { "upload.failure": "noPages" | "pageUnreadable" | "renderTimedOut" };
};

/**
 * A file is read whole or its reading failed: a missing page would read as words the file never had.
 * A page's error can quote the file, so `failure` reports only its kind and the counts.
 */
export function sortPages(results: readonly PromiseSettledResult<UploadPage>[]): {
  failure: FailedPages | null;
  pages: UploadPage[];
} {
  const pages = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  const rejected = results.filter((result) => result.status === "rejected");

  if (pages.length > 0 && rejected.length === 0) {
    return { failure: null, pages };
  }

  const timedOutPages = rejected.filter(
    ({ reason }) => reason instanceof Error && reason.message === RENDER_TIMED_OUT,
  ).length;

  const unreadable = timedOutPages === rejected.length ? "renderTimedOut" : "pageUnreadable";

  return {
    failure: {
      details: { failedPages: rejected.length, pages: results.length, timedOutPages },
      tags: { "upload.failure": results.length === 0 ? "noPages" : unreadable },
    },
    pages,
  };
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

  const { failure, pages } = sortPages(await readPages(upload));

  const saved = await saveUploadReadingStep({
    failed: failure !== null,
    pages,
    sourceId,
    updatedAt: upload.updatedAt,
  });

  // A save that lost to a newer upload, or to the learner removing it, failed nobody.
  if (failure && saved) {
    await reportFromWorkflow("Reading an upload failed", failure);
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
