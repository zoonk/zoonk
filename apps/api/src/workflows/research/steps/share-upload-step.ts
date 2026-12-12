import { type UploadVisibility } from "@zoonk/ai/tasks/research/upload-visibility";
import { findPublisherCopies } from "@zoonk/core/library/sources/find-sources";
import { type SharedUpload, shareSourceUpload } from "@zoonk/core/library/sources/share-upload";

export async function findPublisherCopiesStep(input: Parameters<typeof findPublisherCopies>[0]) {
  "use step";
  return findPublisherCopies(input);
}

export async function shareUploadStep({
  decision,
  sourceId,
  url,
}: {
  decision: UploadVisibility;
  sourceId: string;
  url: string;
}): Promise<SharedUpload | null> {
  "use step";

  return shareSourceUpload({
    language: decision.language,
    publisher: decision.publisher,
    sourceId,
    title: decision.title,
    url,
  });
}
