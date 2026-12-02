import { type parseFeedbackMessageContext } from "@/data/feedback/_utils/feedback-message-context";
import { toWords } from "@/lib/format";
import { getLearnerLabel } from "@/lib/learner-label";
import { type FeedbackReportType, type FeedbackTopic } from "@zoonk/core/feedback/contract";
import { type FeedbackContentKind, type FeedbackStatus, type User } from "@zoonk/db";

const feedbackContentKindLabels: Record<FeedbackContentKind, string> = {
  answerExplanation: "Answer explanation",
  chapter: "Chapter",
  course: "Course",
  item: "Practice question",
  lesson: "Lesson",
  lessonQuestion: "Buddy answer",
  mediaAsset: "Media",
  plan: "Plan",
  planChange: "Plan change",
  step: "Screen",
  stepVariant: "Screen variant",
};

export const feedbackStatusLabels: Record<FeedbackStatus, string> = {
  new: "New",
  read: "Read",
  replied: "Replied",
};

const feedbackReportTypeLabels: Record<FeedbackReportType, string> = {
  saveFailure: "Save problem",
};

const feedbackTopicLabels: Record<FeedbackTopic, string> = {
  idea: "Idea",
  problem: "Problem",
  question: "Question",
};

type FeedbackContext = ReturnType<typeof parseFeedbackMessageContext>;

/**
 * What a message is about, in one phrase: the problem reported, else the content, else what the
 * learner said it is on Help, else the page.
 */
export function getFeedbackSubject(context: FeedbackContext): string {
  if (context.reportType) {
    return feedbackReportTypeLabels[context.reportType];
  }

  if (context.contentKind) {
    return feedbackContentKindLabels[context.contentKind];
  }

  if (context.topic) {
    return feedbackTopicLabels[context.topic];
  }

  const screen = getFeedbackScreen(context);
  return screen ? `${screen} screen` : (context.url ?? "Not recorded");
}

/**
 * The screen it was sent from, in words (apps send a code such as `lesson-completion`), when the
 * message is about something on it rather than the screen itself.
 */
export function getFeedbackOrigin(context: FeedbackContext): string | null {
  const screen = getFeedbackScreen(context);
  return screen && (context.reportType || context.contentKind) ? screen : null;
}

function getFeedbackScreen(context: FeedbackContext): string | null {
  return context.screen ? toWords(context.screen) : null;
}

const platformNames: Partial<Record<string, string>> = {
  android: "Android",
  ios: "iOS",
  web: "Web",
};

export function getFeedbackPlatform(context: FeedbackContext): string | null {
  if (!context.platform) {
    return null;
  }

  return [platformNames[context.platform] ?? context.platform, context.appVersion]
    .filter(Boolean)
    .join(" ");
}

export function getFeedbackLearnerLabel(
  user: Pick<User, "email" | "isAnonymous" | "name" | "username">,
): string {
  return user.isAnonymous ? "Guest" : getLearnerLabel(user);
}
