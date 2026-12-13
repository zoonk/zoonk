"use client";

import { FeedbackLine } from "@zoonk/learn/_components/feedback-line";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Check, X } from "lucide-react";
import { ExplainLine, ExplainLines } from "../_components/activity-explain-lines";
import { type ActivityCheckedProps } from "../activity-renderer";

/** What each reply means and why it fits or doesn't, the best one named whichever was picked. */
export function DialogueSimulatorExplain({
  answer,
  content,
}: ActivityCheckedProps<"dialogueSimulator">) {
  const pickedId = answer?.kind === "selection" ? answer.ids[0] : null;

  return (
    <ExplainLines>
      {content.fields.replies.map((reply) => (
        <ExplainLine
          key={reply.id}
          lead={
            <span className="flex h-5 w-4 shrink-0 items-center">
              {reply.isBest && <Check aria-hidden="true" className="text-success-text size-4" />}
              {!reply.isBest && reply.id === pickedId && (
                <X aria-hidden="true" className="text-destructive-text size-4" />
              )}
            </span>
          }
          note={
            <>
              <p>{reply.translation}</p>
              <p className="text-foreground mt-1">
                {reply.isBest ? (
                  <FeedbackLine kind="bestReply" labelClassName="text-success-text font-medium">
                    <LessonRichText text={reply.why} />
                  </FeedbackLine>
                ) : (
                  <LessonRichText text={reply.why} />
                )}
              </p>
            </>
          }
        >
          {reply.id === pickedId ? (
            <FeedbackLine kind="yourAnswer">{reply.text}</FeedbackLine>
          ) : (
            reply.text
          )}
        </ExplainLine>
      ))}
    </ExplainLines>
  );
}
