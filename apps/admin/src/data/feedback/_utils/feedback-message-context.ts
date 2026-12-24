import {
  type FeedbackReportType,
  type FeedbackTopic,
  feedbackContentKindSchema,
  feedbackReportTypeSchema,
  feedbackTopicSchema,
} from "@zoonk/core/feedback/contract";
import { type FeedbackContentKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";

type MessageProvenance = {
  model: string | null;
  promptVersion: string | null;
  runId: string | null;
};

type FeedbackMessageContext = {
  appVersion: string | null;
  contentId: string | null;
  contentKind: FeedbackContentKind | null;
  platform: string | null;
  provenance: MessageProvenance | null;
  reportType: FeedbackReportType | null;
  schoolId: string | null;
  screen: string | null;
  topic: FeedbackTopic | null;
  url: string | null;
};

function readString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === "string" && value ? value : null;
}

function readContentKind(record: Record<string, unknown>): FeedbackContentKind | null {
  const value = readString(record, "contentKind");
  return feedbackContentKindSchema.safeParse(value).data ?? null;
}

function readProvenance(value: unknown): MessageProvenance | null {
  if (!isJsonObject(value)) {
    return null;
  }

  return {
    model: readString(value, "model"),
    promptVersion: readString(value, "promptVersion"),
    runId: readString(value, "runId"),
  };
}

/**
 * The stored context is JSON, so each field is read defensively and older or partial rows still
 * render.
 */
export function parseFeedbackMessageContext(context: unknown): FeedbackMessageContext {
  const record = isJsonObject(context) ? context : {};

  return {
    appVersion: readString(record, "appVersion"),
    contentId: readString(record, "contentId"),
    contentKind: readContentKind(record),
    platform: readString(record, "platform"),
    provenance: readProvenance(record.provenance),
    reportType: feedbackReportTypeSchema.safeParse(record.reportType).data ?? null,
    schoolId: isUuid(record.schoolId) ? record.schoolId : null,
    screen: readString(record, "screen"),
    topic: feedbackTopicSchema.safeParse(record.topic).data ?? null,
    url: readString(record, "url"),
  };
}
