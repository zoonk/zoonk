"use client";

import { type EssayDraft } from "@zoonk/core/exams/essays/essay-contract";
import { type WritingPrompt } from "@zoonk/core/exams/essays/writing-contract";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { AnswersSaveError } from "../_components/save-error";
import { focusStepTitle } from "../_components/steps";
import { TaskHeaderTitle } from "../_components/task-header";
import { TaskActions } from "../_components/task-layout";
import { EssaySkipButton } from "../essay/essay-skip-button";
import { useFinishTask } from "../essay/use-finish-essay";
import { TaskStudyBlockSkipItem } from "../session/study-block-skip-menu";
import { TaskFrame, TaskMainButton, TaskMainLink } from "../shell/task-frame";
import { type NextStep, getNextStep } from "./next-step";
import { type WritingDraftState, useWritingDraft } from "./use-writing-draft";
import { WritingFeedbackMenu } from "./writing-feedback-menu";
import { useHeaderLabel } from "./writing-header";
import { WritingQuestionScreen } from "./writing-question";
import { WritingRefused } from "./writing-refused";
import { WritingResultView } from "./writing-result";
import { type RefusedRewrite, RewriteButton, RewriteNote } from "./writing-rewrite";
import { type WritingActions, type WrittenEssay } from "./writing-types";
import { WriteScreen } from "./writing-write-screen";

export type {
  TomorrowTask,
  WritingActions,
  WritingDraftAnswer,
  WritingStartAnswer,
} from "./writing-types";

type Mode = "question" | "refused" | "result" | "write";

type Hrefs = {
  /** The plan's page that lists the answer. */
  answers?: string | null;
  exit: string;
};

/**
 * The way on from a result. A whole answer is an hour's work, so its rewrite waits for another day
 * (the answer's own page offers it) unless there was too little to grade. Edits the device still
 * holds keep the bar that brings them back.
 */
function ResultActions({
  finishing,
  onRewrite,
  refused,
  rewriting,
  step,
  unit,
  unsent,
}: {
  finishing: ReturnType<typeof useFinishTask>;
  onRewrite: () => void;
  refused: RefusedRewrite | null;
  rewriting: boolean;
  step: NextStep["kind"];
  unit: WritingPrompt["unit"];
  unsent: boolean;
}) {
  const t = useExtracted();
  const onlyContinues = step === "done" || (unit === "answer" && step !== "short");

  if (!unsent && onlyContinues) {
    return (
      <TaskMainButton busy={finishing.pending} onClick={() => void finishing.finish()}>
        {t("Continue")}
      </TaskMainButton>
    );
  }

  return (
    <>
      {unsent ? (
        <EssaySkipButton finishing={finishing} />
      ) : (
        <Button
          busy={finishing.pending}
          className="shrink-0"
          onClick={() => void finishing.finish()}
          size="xl"
          variant="outline"
        >
          {t("Continue")}
        </Button>
      )}
      <RewriteButton busy={rewriting} onRewrite={onRewrite} refused={refused} />
    </>
  );
}

function ResultScreen({
  closed,
  essay,
  finish,
  firstDraft,
  graded,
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
  hrefs: Hrefs;
  onRewrite: () => void;
  /** Why the last press on Rewrite opened nothing. */
  refused: RefusedRewrite | null;
  rewriting: boolean;
  /** Changes made after a send whose answer was lost: the grade is the first text's. */
  unsent: boolean;
}) {
  const t = useExtracted();
  const { itemId, writing } = essay;
  const finishing = useFinishTask(finish);
  const label = useHeaderLabel(writing);

  useEffect(() => focusStepTitle(document.body), []);

  const note = () => {
    if (finishing.failures > 0 && !finishing.pending) {
      return (
        <AnswersSaveError failures={finishing.failures} onRetry={() => void finishing.finish()} />
      );
    }

    if (refused) {
      return <RewriteNote refused={refused} />;
    }

    return (
      unsent &&
      !closed && (
        <p className="text-muted-foreground text-sm" role="status">
          {t(
            "This grade is for the version you sent first. Your changes are kept for your rewrite.",
          )}
        </p>
      )
    );
  };

  return (
    <TaskFrame
      exitHref={hrefs.exit}
      footer={
        <TaskActions>
          {closed ? (
            <TaskMainLink href={hrefs.exit}>{t("Done")}</TaskMainLink>
          ) : (
            <ResultActions
              finishing={finishing}
              onRewrite={onRewrite}
              refused={refused}
              rewriting={rewriting}
              step={getNextStep({ grade: graded.grade, text: graded.text }).kind}
              unit={writing.unit}
              unsent={unsent}
            />
          )}
        </TaskActions>
      }
      footerNote={note()}
      headerEnd={<WritingFeedbackMenu itemId={itemId} screen="writing-result" />}
      headerTitle={<TaskHeaderTitle heading={false} title={label} />}
    >
      <WritingResultView
        answersHref={hrefs.answers}
        firstDraft={firstDraft?.grade}
        grade={graded.grade}
        prompt={writing}
        question={essay}
        text={graded.text}
      />
    </TaskFrame>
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
  const label = useHeaderLabel(essay.writing);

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
  if (essay.draft?.text.trim()) {
    return "question";
  }

  return results.length > 0 ? "result" : "question";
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
  const draft = useWritingDraft({ actions, essay, showingGrade: mode === "result" });
  const latest = results[0];
  const closed = essay.status === "completed" || essay.status === "skipped";
  const unsent = latest !== undefined && draft.text.trim() !== "" && draft.text !== latest.text;

  const finish = () => actions.finish(draft.discard);

  async function rewrite() {
    if (!latest) {
      return;
    }

    setRewriting(true);

    const started = await actions
      .start({ previousAttemptId: latest.attemptId })
      .catch(() => ({ status: "failed" as const }));

    setRewriting(false);

    if (started.status === "ready") {
      draft.restart({ admissionId: started.admissionId, from: unsent ? draft.text : latest.text });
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
          onContinue={finish}
          task={{
            minutes: essay.pacing?.minutes ?? null,
            title: essay.writing.title,
            unit: essay.writing.unit,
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
          finish={finish}
          firstDraft={results.length > 1 ? results.at(-1) : undefined}
          graded={latest}
          hrefs={hrefs}
          onRewrite={() => void rewrite()}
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
