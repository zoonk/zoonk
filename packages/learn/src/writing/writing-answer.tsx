"use client";

import { type writingAttemptSchema } from "@zoonk/core/exams/essays/essay-contract";
import { useState } from "react";
import { type z } from "zod";
import { TaskHeaderTitle } from "../_components/task-header";
import { TaskActions } from "../_components/task-layout";
import { TaskFrame } from "../shell/task-frame";
import { getNextStep } from "./next-step";
import { useDeviceDraft } from "./use-writing-draft";
import { getUnsentEdit } from "./writing-draft-choice";
import { WritingFeedbackMenu } from "./writing-feedback-menu";
import { useHeaderLabel } from "./writing-header";
import { WritingRefused } from "./writing-refused";
import { WritingResultView } from "./writing-result";
import { type RefusedRewrite, RewriteButton, RewriteNote, UnsentNote } from "./writing-rewrite";

type Answer = z.infer<typeof writingAttemptSchema>;

export type RewriteAnswer = RefusedRewrite | "limitReached" | "ready";

export function WritingAnswerScreen({
  answer,
  answersHref,
  exitHref,
  rewrite,
}: {
  answer: Answer;
  answersHref?: string | null;
  exitHref: string;
  /**
   * Starts a rewrite and opens it, from the edits this device kept after the answer was sent when it
   * has any; only where this answer can still be rewritten.
   */
  rewrite?: (unsent: string | null) => Promise<RewriteAnswer>;
}) {
  const label = useHeaderLabel(answer.writing);
  const [asked, setAsked] = useState<RewriteAnswer | null>(null);
  const [asking, setAsking] = useState(false);
  const { kept } = useDeviceDraft(answer.blockId);

  const unsent = getUnsentEdit({ admissionId: answer.admissionId, gradedText: answer.text, kept });
  const step = getNextStep({ grade: answer.grade, text: answer.text });
  const offered = step.kind === "done" && unsent === null ? undefined : rewrite;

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

  const ask = async (start: NonNullable<typeof rewrite>) => {
    setAsking(true);
    const result = await start(unsent).catch(() => "failed" as const);
    setAsked(result);
    setAsking(result === "ready");
  };

  const refused = asked === "failed" || asked === "signUpRequired" ? asked : null;

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        offered && (
          <TaskActions>
            <RewriteButton busy={asking} onRewrite={() => void ask(offered)} refused={refused} />
          </TaskActions>
        )
      }
      footerNote={refused ? <RewriteNote refused={refused} /> : unsent && <UnsentNote />}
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
