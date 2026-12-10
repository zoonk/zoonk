import {
  type UploadPage,
  type UploadReading,
  findOwedUpload,
  readUploadPage,
  saveUploadReading,
} from "@zoonk/core/library/sources/read-upload-pages";
import { FatalError } from "workflow";
import { startOnce } from "../_shared/run-token";
import { reportFromWorkflow } from "../_shared/workflow-report";

const CONCURRENT_PAGES = 4;

async function findOwedUploadStep(sourceId: string) {
  "use step";

  return findOwedUpload(sourceId);
}

async function readUploadPageStep(input: {
  index: number;
  upload: UploadReading;
}): Promise<UploadPage> {
  "use step";

  const text = await readUploadPage(input);

  if (text === null) {
    throw new FatalError("PDF page rendering exceeded its time limit");
  }

  return { index: input.index, text };
}

async function saveUploadReadingStep(
  input: Parameters<typeof saveUploadReading>[0],
): Promise<boolean> {
  "use step";

  return saveUploadReading(input);
}

async function readPages(upload: UploadReading) {
  const waves = Array.from(
    { length: Math.ceil(upload.indices.length / CONCURRENT_PAGES) },
    (_, wave) => upload.indices.slice(wave * CONCURRENT_PAGES, (wave + 1) * CONCURRENT_PAGES),
  );

  return waves.reduce<Promise<PromiseSettledResult<UploadPage>[]>>(async (pending, wave) => {
    const completed = await pending;

    // oxlint-disable-next-line zoonk/no-silent-catch -- A page that can't be read marks the upload failed, which the workflow reports once it saves.
    const next = await Promise.allSettled(
      wave.map((index) => readUploadPageStep({ index, upload })),
    );

    return [...completed, ...next];
  }, Promise.resolve([]));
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

  const saved = await saveUploadReadingStep({
    failed,
    pages: results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : [])),
    sourceId,
    updatedAt: upload.updatedAt,
  });

  // A save that lost to a newer upload, or to the learner removing it, failed nobody.
  if (failed && saved) {
    await reportFromWorkflow("Reading an upload failed", {
      details: { failedPages: rejected.length, pages: results.length },
      error: rejected[0]?.reason,
    });
  }
}

export function startUploadReading(sourceId: string) {
  return startOnce(readUploadWorkflow, [sourceId], `source-reading:${sourceId}`);
}
