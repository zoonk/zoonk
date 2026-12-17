"use client";

import { type writingAttemptSchema } from "@zoonk/core/exams/essays/essay-contract";
import { useState } from "react";
import { type z } from "zod";
import { TaskHeaderTitle } from "../_components/task-header";
import { TaskActions } from "../_components/task-layout";
import { TaskFrame } from "../shell/task-frame";
import { WritingFeedbackMenu } from "./writing-feedback-menu";
import { useHeaderLabel } from "./writing-header";
import { WritingRefused } from "./writing-refused";
import { WritingResultView } from "./writing-result";
import { type RefusedRewrite, RewriteButton, RewriteNote } from "./writing-rewrite";

type Answer = z.infer<typeof writingAttemptSchema>;

export type RewriteAnswer = RefusedRewrite | "limitReached" | "ready";

/** A past answer from the written part's page, read as its result was, and rewritten from here. */
export function WritingAnswerScreen({
  answer,
  answersHref,
  exitHref,
  rewrite,
}: {
  answer: Answer;
  answersHref?: string | null;
  exitHref: string;
  /** Starts a rewrite and opens it; only where this answer can still be rewritten. */
  rewrite?: () => Promise<RewriteAnswer>;
}) {
  const label = useHeaderLabel(answer.writing);
  const [asked, setAsked] = useState<RewriteAnswer | null>(null);
  const [asking, setAsking] = useState(false);

  if (asked === "limitReached") {
    return (
      <WritingRefused
        hrefs={{ exit: exitHref }}
        onContinue={async () => {
          setAsked(null);
          return true;
        }}
        task={{
          minutes: null,
          title: answer.writing.title,
          unit: answer.writing.unit,
          writingTask: answer.writingTask ?? null,
        }}
      />
    );
  }

  const ask = async (start: () => Promise<RewriteAnswer>) => {
    setAsking(true);
    const result = await start().catch(() => "failed" as const);
    setAsked(result);
    setAsking(result === "ready");
  };

  const refused = asked === "failed" || asked === "signUpRequired" ? asked : null;

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        rewrite && (
          <TaskActions>
            <RewriteButton busy={asking} onRewrite={() => void ask(rewrite)} refused={refused} />
          </TaskActions>
        )
      }
      footerNote={refused && <RewriteNote refused={refused} />}
      headerEnd={<WritingFeedbackMenu itemId={answer.itemId} screen="writing-result" />}
      headerTitle={<TaskHeaderTitle heading={false} title={answer.writing.title || label} />}
    >
      <WritingResultView
        answersHref={answersHref}
        grade={answer.grade}
        prompt={answer.writing}
        question={
          answer.question === null ? null : { context: answer.context, question: answer.question }
        }
        reopened
        text={answer.text}
      />
    </TaskFrame>
  );
}
