"use client";

import { type EssayDraft } from "@zoonk/core/exams/essays/essay-contract";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { afterPageLoad } from "@zoonk/utils/after-page-load";
import { useExtracted } from "next-intl";
import { Suspense, useEffect, useState } from "react";
import { PendingMeter } from "../_components/pending-readout";
import { TaskHeaderTitle } from "../_components/task-header";
import { TaskActions } from "../_components/task-layout";
import { TaskStudyBlockSkipItem } from "../session/study-block-skip-menu";
import { TaskFrame, TaskMainButton } from "../shell/task-frame";
import { useDeviceDraft } from "./use-device-draft";
import { type WritingDraftState, useWritingDraft } from "./use-writing-draft";
import { getUnsentEdit } from "./writing-draft-choice";
import { WritingFeedbackMenu } from "./writing-feedback-menu";
import { useHeaderLabel } from "./writing-header";
import { WritingQuestionScreen } from "./writing-question";
import { WritingRefused } from "./writing-refused";
import { type ResultScreenProps } from "./writing-result-screen";
import { type RefusedRewrite } from "./writing-rewrite";
import { type WritingActions, type WrittenEssay } from "./writing-types";
import { WriteScreen } from "./writing-write-screen";

export type {
  TomorrowTask,
  WritingActions,
  WritingDraftAnswer,
  WritingStartAnswer,
} from "./writing-types";

type Mode = "question" | "refused" | "result" | "write";

type Hrefs = { answers?: string | null; exit: string };

const resultScreen = createOnDemand(() => import("./writing-result-screen"));

function LoadedResultScreen(props: ResultScreenProps) {
  const { ResultScreen } = resultScreen.useRequiredModule();
  return <ResultScreen {...props} />;
}

/** Writing comes first, so the walk's code loads after the page and is in before a grade opens it. */
function OnDemandResultScreen(props: ResultScreenProps) {
  const label = useHeaderLabel();

  // Server rendering and hydration wait here, so the result is drawn with no boundary that could
  // stream or flash its placeholder; only code that failed to load waits in one.
  const loaded = resultScreen.useModule();

  if (loaded) {
    return <loaded.ResultScreen {...props} />;
  }

  return (
    <Suspense
      fallback={
        <TaskFrame exitHref={props.hrefs.exit} headerTitle={<TaskHeaderTitle title={label} />}>
          <div aria-busy="true">
            <PendingMeter />
          </div>
        </TaskFrame>
      }
    >
      <LoadedResultScreen {...props} />
    </Suspense>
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
  const { kept } = useDeviceDraft(essay.blockId);
  const latest = results[0];
  const closed = essay.status === "completed" || essay.status === "skipped";

  useEffect(() => {
    void afterPageLoad().then(() => resultScreen.load());
  }, []);

  const edit =
    latest && essay.status !== "skipped"
      ? getUnsentEdit({ admissionId: essay.admissionId ?? null, kept, latest })
      : null;

  const backToResult = async () => {
    setMode("result");
    return true;
  };

  /**
   * Starts from the answer shown, with the edits kept here when there are any. When another device
   * rewrote that answer and had it graded since, nothing starts: the newer answer shows instead.
   */
  async function rewrite(from: EssayDraft) {
    setRewriting(true);

    const started = await actions
      .start({ previousAttemptId: from.attemptId })
      .catch(() => ({ status: "failed" as const }));

    setRewriting(false);

    if (started.status === "moved") {
      const { latest: newer } = started;

      setResults((current) => [
        newer,
        ...current.filter((one) => one.attemptId !== newer.attemptId),
      ]);

      setRefused(null);
    } else if (started.status === "ready") {
      draft.restart({
        admissionId: started.admissionId,
        from: edit?.text ?? from.text,
        other: edit && edit.over !== from.attemptId ? from.text : null,
      });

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
        <OnDemandResultScreen
          closed={closed}
          essay={essay}
          finish={actions.finish}
          firstDraft={results.length > 1 ? results.at(-1) : undefined}
          graded={latest}
          gradedHere={gradedHere}
          hrefs={hrefs}
          onRewrite={() => void rewrite(latest)}
          refused={refused}
          rewriting={rewriting}
          unsent={edit}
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
          onGraded={async (graded) => {
            await resultScreen.load();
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
