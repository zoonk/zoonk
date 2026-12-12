import "server-only";
import {
  type UploadVisibility,
  classifyUploadVisibility,
} from "@zoonk/ai/tasks/research/upload-visibility";
import { loadUploadForVisibility } from "./load-source-documents";
import { type ResearchAnalytics } from "./research-analytics";

export async function classifyUpload({
  analytics,
  ownerId,
  sourceId,
}: {
  analytics: ResearchAnalytics;
  ownerId: string;
  sourceId: string;
}): Promise<UploadVisibility | null> {
  const document = await loadUploadForVisibility({ ownerId, sourceId });

  if (!document) {
    return null;
  }

  const { data } = await classifyUploadVisibility({
    analytics,
    document,
    fileName: document.title,
  });

  return data;
}
