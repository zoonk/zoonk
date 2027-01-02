import { type FeedbackContentKind } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { FEEDBACK_TOPICS, MAX_FEEDBACK_MESSAGE_LENGTH } from "./feedback-fields";

const MAX_FEEDBACK_SCREEN_LENGTH = 100;
const MAX_FEEDBACK_URL_LENGTH = 2000;
const MAX_APP_VERSION_LENGTH = 50;

const feedbackContentKinds = {
  answerExplanation: "answerExplanation",
  chapter: "chapter",
  course: "course",
  item: "item",
  lesson: "lesson",
  lessonQuestion: "lessonQuestion",
  mediaAsset: "mediaAsset",
  plan: "plan",
  planChange: "planChange",
  step: "step",
} as const satisfies { [Kind in FeedbackContentKind]: Kind };

export const feedbackContentKindSchema = z.enum(feedbackContentKinds);
const feedbackPlatformSchema = z.enum(["android", "ios", "web"]);
export const feedbackReportTypeSchema = z.enum(["birthYear", "saveFailure"]);
/** What a message sent from Help is: the learner picks it beside the message. */
export const feedbackTopicSchema = z.enum(FEEDBACK_TOPICS);

const feedbackContextSchema = z.object({
  appVersion: z.string().trim().max(MAX_APP_VERSION_LENGTH).optional(),
  contentId: uuidSchema().optional(),
  contentKind: feedbackContentKindSchema.optional(),
  platform: feedbackPlatformSchema.optional(),
  reportType: feedbackReportTypeSchema.optional(),
  screen: z.string().trim().max(MAX_FEEDBACK_SCREEN_LENGTH).optional(),
  topic: feedbackTopicSchema.optional(),
  url: z.string().trim().max(MAX_FEEDBACK_URL_LENGTH).optional(),
});

export const feedbackMessageInputSchema = z.object({
  context: feedbackContextSchema.optional(),
  email: z.email().optional(),
  message: z.string().trim().min(1).max(MAX_FEEDBACK_MESSAGE_LENGTH),
});

export type FeedbackTarget = Required<Pick<FeedbackContext, "contentId" | "contentKind">>;
export type FeedbackContext = z.infer<typeof feedbackContextSchema>;
export type FeedbackPlatform = z.infer<typeof feedbackPlatformSchema>;
export type FeedbackReportType = z.infer<typeof feedbackReportTypeSchema>;
export type FeedbackTopic = z.infer<typeof feedbackTopicSchema>;

/** What a message keeps beside the context it was sent with. */
export type StoredFeedbackContext = FeedbackContext & {
  provenance?: Record<string, string | null>;
  /** Whose people wrote it, as the server found out. A sender can't say it. */
  schoolId?: string;
};
export type FeedbackMessageInput = z.infer<typeof feedbackMessageInputSchema>;
