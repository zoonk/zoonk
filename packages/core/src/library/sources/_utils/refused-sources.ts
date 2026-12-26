import "server-only";
import { type FetchedDocument, PermanentDocumentError, fetchDocument } from "../fetch-document";
import { isRefusedPublisher } from "../reuse-policy";
import { type SourceTopic } from "../source-contract";

/**
 * What guidance a lesson reads never comes from a textbook's publisher or a paid platform. An exam
 * or a product can be such a company's own, so those are read from it.
 */
function assertNotRefused({ topic, url }: { topic?: SourceTopic; url: string }): void {
  if (topic === "guideline" && isRefusedPublisher({ url })) {
    throw new PermanentDocumentError(`${url} is from a publisher whose material we never read`);
  }
}

/** Refused before it's downloaded, and again where a redirect ended. */
export async function fetchReadableDocument({
  topic,
  url,
}: {
  topic?: SourceTopic;
  url: string;
}): Promise<FetchedDocument> {
  assertNotRefused({ topic, url });
  const document = await fetchDocument(url);
  assertNotRefused({ topic, url: document.url });

  return document;
}
