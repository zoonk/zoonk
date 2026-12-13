import { FeedbackLine } from "@zoonk/learn/_components/feedback-line";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";

export function NotQuite({ reason }: { reason: string }) {
  return (
    <FeedbackLine kind="notQuite" labelClassName="text-destructive-text font-semibold">
      <LessonRichText text={reason} />
    </FeedbackLine>
  );
}
