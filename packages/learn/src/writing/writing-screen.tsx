"use client";

import { type EssayDraft } from "@zoonk/core/exams/essays/essay-contract";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { AnswersSaveError } from "../_components/save-error";
import { Steps, focusStepTitle } from "../_components/steps";
import { TaskHeaderTitle } from "../_components/task-header";
import { TaskActions } from "../_components/task-layout";
import { useFinishTask } from "../essay/use-finish-essay";
import { TaskStudyBlockSkipItem } from "../session/study-block-skip-menu";
import { TaskFrame, TaskMainButton } from "../shell/task-frame";
import { type WritingDraftState, useWritingDraft } from "./use-writing-draft";
import { AllFeedbackItem, WritingFeedbackMenu } from "./writing-feedback-menu";
import { useHeaderLabel } from "./writing-header";
import { WritingQuestionScreen } from "./writing-question";
import { WritingRefused } from "./writing-refused";
import { ResultActions } from "./writing-result-actions";
import { type RefusedRewrite, RewriteNote, UnsentNote } from "./writing-rewrite";
import { type WritingActions, type WrittenEssay } from "./writing-types";
import { canRewrite, getWalkScreens, isUngraded, toWalkItems } from "./writing-walk";
import { WritingWalkScreen } from "./writing-walk-screens";
import { WriteScreen } from "./writing-write-screen";

export type {
  TomorrowTask,
  WritingActions,
  WritingDraftAnswer,
  WritingStartAnswer,
} from "./writing-types";

type Mode = "question" | "refused" | "result" | "write";

type Hrefs = { answers?: string | null; exit: string };

function ResultScreen({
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
}: {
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
  /** Changes made after a send whose answer was lost: the grade is the first text's. */
  unsent: boolean;
}) {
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

    return unsent && <UnsentNote />;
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
        rewritable={!skipped && canRewrite(graded.grade, unsent)}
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
          unsent={unsent}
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

function QuestionScreen({
  draft,
  essay,
  hrefs,
  onWrite,
}: {
  draft: WritingDraftState;
  essay: WrittenEssay;
  hrefs: { exit: string };
  onWrite: () => void;
}) {
  const t = useExtracted();
  const label = useHeaderLabel();

  return (
    <TaskFrame
      exitHref={hrefs.exit}
      footer={
        <TaskActions>
          <TaskMainButton onClick={onWrite}>
            {draft.text.trim() ? t("Continue") : t("Write")}
          </TaskMainButton>
        </TaskActions>
      }
      headerEnd={
        <WritingFeedbackMenu itemId={essay.itemId} screen="writing-question">
          <TaskStudyBlockSkipItem beforeSkip={draft.flush} />
        </WritingFeedbackMenu>
      }
      headerTitle={<TaskHeaderTitle heading={false} title={label} />}
    >
      <WritingQuestionScreen question={essay} />
    </TaskFrame>
  );
}

function initialMode(essay: WrittenEssay, results: EssayDraft[]): Mode {
  return essay.draft || results.length === 0 ? "question" : "result";
}

/** A written question of an exam: read it, write it, read the grade, rewrite. */
export function WritingScreen({
  actions,
  essay,
  hrefs,
}: {
  actions: WritingActions;
  essay: WrittenEssay;
  hrefs: Hrefs;
}) {
  const [results, setResults] = useState(essay.drafts);
  const [mode, setMode] = useState<Mode>(() => initialMode(essay, results));
  const [rewriting, setRewriting] = useState(false);
  const [refused, setRefused] = useState<RefusedRewrite | null>(null);
  const [gradedHere, setGradedHere] = useState(false);
  const draft = useWritingDraft({ actions, essay, showingGrade: mode === "result" });
  const latest = results[0];
  const closed = essay.status === "completed" || essay.status === "skipped";

  const unsent =
    latest !== undefined &&
    essay.status !== "skipped" &&
    draft.text.trim() !== "" &&
    draft.text !== latest.text;

  const backToResult = async () => {
    setMode("result");
    return true;
  };

  /**
   * Starts from the answer shown, or, when another device rewrote and graded it since, from that
   * newer answer: what's typed here goes with it either way.
   */
  async function rewrite(from: EssayDraft, typed: string | null, moved = false) {
    setRewriting(true);

    const started = await actions
      .start({ previousAttemptId: from.attemptId })
      .catch(() => ({ status: "failed" as const }));

    if (started.status === "moved" && !moved) {
      const { latest: newer } = started;
      await rewrite(newer, typed, true);

      setResults((current) => [
        newer,
        ...current.filter(({ attemptId }) => attemptId !== newer.attemptId),
      ]);

      return;
    }

    setRewriting(false);

    if (started.status === "ready") {
      draft.restart({ admissionId: started.admissionId, from: typed ?? from.text });
      setRefused(null);
      setMode("write");
    } else if (started.status === "limitReached") {
      setMode("refused");
    } else {
      setRefused(started.status === "signUpRequired" ? "signUpRequired" : "failed");
    }
  }

  const screen = () => {
    if (mode === "refused") {
      return (
        <WritingRefused
          hrefs={hrefs}
          onContinue={closed ? backToResult : actions.finish}
          task={{
            minutes: essay.pacing?.minutes ?? null,
            title: essay.writing.title,
            writingTask: essay.writingTask ?? null,
          }}
        />
      );
    }

    if (mode === "result" && latest) {
      return (
        <ResultScreen
          closed={closed}
          essay={essay}
          finish={actions.finish}
          firstDraft={results.length > 1 ? results.at(-1) : undefined}
          graded={latest}
          gradedHere={gradedHere}
          hrefs={hrefs}
          onRewrite={() => void rewrite(latest, unsent ? draft.text : null)}
          refused={refused}
          rewriting={rewriting}
          unsent={unsent}
        />
      );
    }

    if (mode === "write") {
      return (
        <WriteScreen
          actions={actions}
          draft={draft}
          essay={essay}
          hrefs={hrefs}
          onGraded={(graded) => {
            setResults((current) => [graded, ...current]);
            setGradedHere(true);
            setMode("result");
          }}
          rewrite={results.length > 0}
        />
      );
    }

    return (
      <QuestionScreen draft={draft} essay={essay} hrefs={hrefs} onWrite={() => setMode("write")} />
    );
  };

  return screen();
}
