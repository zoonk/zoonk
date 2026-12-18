"use client";

import { type writingAttemptSchema } from "@zoonk/core/exams/essays/essay-contract";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useState } from "react";
import { type z } from "zod";
import { Steps } from "../_components/steps";
import { useDeviceDraft } from "./use-device-draft";
import { type UnsentEdit, getUnsentEdit } from "./writing-draft-choice";
import { AllFeedbackItem, WritingFeedbackMenu } from "./writing-feedback-menu";
import { useHeaderLabel } from "./writing-header";
import { type RefusedRewrite, RewriteButton, RewriteNote, UnsentNote } from "./writing-rewrite";
import { canRewrite, getWalkScreens, toWalkItems } from "./writing-walk";
import { WritingWalkScreen } from "./writing-walk-screens";

const refusedScreen = createOnDemand(() => import("./writing-refused"));

type Answer = z.infer<typeof writingAttemptSchema>;

/** "ready": another page opens next, the rewrite or the block's newer answer. */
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
   * Starts a rewrite and opens it, with the edits this device kept after one of the block's answers
   * was graded when it has any; only where this answer can still be rewritten.
   */
  rewrite?: (unsent: UnsentEdit | null) => Promise<RewriteAnswer>;
}) {
  const label = useHeaderLabel();
  const [asked, setAsked] = useState<RewriteAnswer | null>(null);
  const [asking, setAsking] = useState(false);
  const limited = asked === "limitReached";
  const WritingRefused = refusedScreen.useModule({ enabled: limited })?.WritingRefused;
  const { kept } = useDeviceDraft(answer.blockId);

  const unsent = getUnsentEdit({ admissionId: answer.admissionId, kept, latest: answer });
  const offered = canRewrite(answer.grade, unsent !== null) ? rewrite : undefined;

  if (limited && WritingRefused) {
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
          writingTask: answer.writingTask ?? null,
        }}
      />
    );
  }

  const ask = async (start: NonNullable<typeof rewrite>) => {
    setAsking(true);
    const result = await start(unsent).catch(() => "failed" as const);
    const shown = result !== "limitReached" || (await refusedScreen.load()) ? result : "failed";
    setAsked(shown);
    setAsking(result === "ready");
  };

  const refused = asked === "failed" || asked === "signUpRequired" ? asked : null;

  const items = toWalkItems({
    renderMenu: (allFeedback) => (
      <WritingFeedbackMenu itemId={answer.itemId} screen="writing-result">
        {allFeedback && <AllFeedbackItem to={allFeedback} />}
      </WritingFeedbackMenu>
    ),
    renderScreen: (screen) => (
      <WritingWalkScreen
        answersHref={answersHref}
        grade={answer.grade}
        prompt={answer.writing}
        question={
          answer.question === null ? null : { context: answer.context, question: answer.question }
        }
        reopened
        screen={screen}
        text={answer.text}
      />
    ),
    screens: getWalkScreens(answer.grade),
  });

  return (
    <Steps
      exitHref={exitHref}
      finalAction={
        offered && (
          <RewriteButton busy={asking} onRewrite={() => void ask(offered)} refused={refused} />
        )
      }
      items={items}
      note={
        refused ? (
          <RewriteNote refused={refused} />
        ) : (
          unsent?.over === answer.attemptId && <UnsentNote />
        )
      }
      startAtEnd
      title={answer.writing.title || label}
    />
  );
}
