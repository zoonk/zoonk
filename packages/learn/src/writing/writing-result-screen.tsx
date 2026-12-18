"use client";

import { type EssayDraft } from "@zoonk/core/exams/essays/essay-contract";
import { useEffect } from "react";
import { AnswersSaveError } from "../_components/save-error";
import { Steps, focusStepTitle } from "../_components/steps";
import { useFinishTask } from "../essay/use-finish-essay";
import { type UnsentEdit } from "./writing-draft-choice";
import { AllFeedbackItem, WritingFeedbackMenu } from "./writing-feedback-menu";
import { useHeaderLabel } from "./writing-header";
import { ResultActions } from "./writing-result-actions";
import { type RefusedRewrite, RewriteNote, UnsentNote } from "./writing-rewrite";
import { type WrittenEssay } from "./writing-types";
import { canRewrite, getWalkScreens, isUngraded, toWalkItems } from "./writing-walk";
import { WritingWalkScreen } from "./writing-walk-screens";

type Hrefs = { answers?: string | null; exit: string };

export type ResultScreenProps = {
  closed: boolean;
  essay: WrittenEssay;
  finish: () => Promise<boolean>;
  firstDraft?: EssayDraft;
  graded: EssayDraft;
  /** Graded in this editor just now, so its walk starts at the score even on a finished block. */
  gradedHere: boolean;
  hrefs: Hrefs;
  onRewrite: () => void;
  refused: RefusedRewrite | null;
  rewriting: boolean;
  /**
   * Edits this device kept after a send whose answer was lost, for the rewrite: of this answer, its
   * grade is the first text's; of an earlier one, another device has rewritten it since.
   */
  unsent: UnsentEdit | null;
};

export function ResultScreen({
  closed,
  essay,
  finish,
  firstDraft,
  graded,
  gradedHere,
  hrefs,
  onRewrite,
  refused,
  rewriting,
  unsent,
}: ResultScreenProps) {
  const { itemId, writing } = essay;
  const finishing = useFinishTask(finish);
  const label = useHeaderLabel();
  const skipped = essay.status === "skipped";

  useEffect(() => focusStepTitle(document.body), []);

  const note = () => {
    if (finishing.failures > 0 && !finishing.pending && !rewriting) {
      return (
        <AnswersSaveError failures={finishing.failures} onRetry={() => void finishing.finish()} />
      );
    }

    if (refused) {
      return <RewriteNote refused={refused} />;
    }

    return unsent?.over === graded.attemptId && <UnsentNote />;
  };

  const items = toWalkItems({
    renderMenu: (allFeedback) => (
      <WritingFeedbackMenu itemId={itemId} screen="writing-result">
        {allFeedback && <AllFeedbackItem to={allFeedback} />}
      </WritingFeedbackMenu>
    ),
    renderScreen: (screen) => (
      <WritingWalkScreen
        answersHref={hrefs.answers}
        firstDraft={firstDraft?.grade}
        grade={graded.grade}
        prompt={writing}
        question={essay}
        rewritable={!skipped && canRewrite(graded.grade, unsent !== null)}
        screen={screen}
        text={graded.text}
      />
    ),
    screens: getWalkScreens(graded.grade),
  });

  return (
    <Steps
      exitHref={hrefs.exit}
      finalAction={
        <ResultActions
          closed={closed}
          exitHref={hrefs.exit}
          finishing={finishing}
          onRewrite={onRewrite}
          refused={refused}
          rewriting={rewriting}
          ungraded={!skipped && isUngraded(graded.grade)}
          unsent={unsent !== null}
        />
      }
      items={items}
      key={graded.attemptId}
      note={note()}
      startAtEnd={closed && !gradedHere}
      title={label}
    />
  );
}
