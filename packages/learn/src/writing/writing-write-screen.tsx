"use client";

import { type EssayDraft } from "@zoonk/core/exams/essays/essay-contract";
import { MAX_ESSAY_CHARACTERS } from "@zoonk/core/exams/essays/essay-limits";
import { cn } from "@zoonk/ui/lib/utils";
import { settleWithin } from "@zoonk/utils/timeout";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { DetailsDrawer } from "../_components/details-drawer";
import { TaskHeaderTitle } from "../_components/task-header";
import { TASK_COLUMN_CLASS, TaskActions, TaskBody } from "../_components/task-layout";
import { type EssayStatus, GRADING_BOUNDS, StatusLine } from "../essay/essay-status-line";
import { StudyBlockSkipItem, useStudyBlockSkip } from "../session/study-block-skip-menu";
import { TaskExitDialog } from "../shell/task-exit-dialog";
import { TaskFrame, TaskMainButton } from "../shell/task-frame";
import { type WritingDraftState } from "./use-writing-draft";
import { WritingConflictDialog } from "./writing-conflict-dialog";
import { WritingEditor, WritingLineCount } from "./writing-editor";
import { WritingFeedbackMenu } from "./writing-feedback-menu";
import { useHeaderLabel } from "./writing-header";
import { WritingCriteriaSection, WritingQuestionBody } from "./writing-question";
import { type WritingActions, type WrittenEssay } from "./writing-types";

function QuestionDrawer({ essay, label }: { essay: WrittenEssay; label: string }) {
  return (
    <span className="with-aside:hidden flex">
      <DetailsDrawer label={label} title={essay.writing.title} trigger="bar">
        <div className="flex flex-col gap-8">
          <WritingQuestionBody question={essay} />
          <WritingCriteriaSection writing={essay.writing} />
        </div>
      </DetailsDrawer>
    </span>
  );
}

/** The field fills the screen; the question is one tap away on a phone and beside it on a computer. */
export function WriteScreen({
  actions,
  draft,
  essay,
  hrefs,
  onGraded,
  rewrite,
}: {
  actions: WritingActions;
  draft: WritingDraftState;
  essay: WrittenEssay;
  hrefs: { exit: string };
  /** The result opens when this settles; until then the answer still shows as being graded. */
  onGraded: (graded: EssayDraft) => Promise<void>;
  rewrite: boolean;
}) {
  const t = useExtracted();
  const [skipping, setSkipping] = useState(false);
  const skip = useStudyBlockSkip();
  const [status, setStatus] = useState<EssayStatus>("idle");
  const label = useHeaderLabel();
  const countId = useId();
  const fits = draft.text.length <= MAX_ESSAY_CHARACTERS;
  const canSend = draft.text.trim().length > 0 && fits && status !== "pending" && !skipping;

  // The draft is saved and held still while the day changes under it.
  const leaveWith = async (leave: (before: () => Promise<boolean>) => Promise<void>) => {
    if (skipping) {
      return;
    }

    setSkipping(true);
    draft.lock(true);

    try {
      await leave(draft.flush);
    } finally {
      draft.lock(false);
      setSkipping(false);
    }
  };

  const fail = () => {
    draft.lock(false);
    setStatus("error");
  };

  // From the tap until grading fails or the result opens, the field is read-only: what's graded
  // is what's on screen.
  async function send() {
    setStatus("pending");
    draft.lock(true);
    const text = draft.text;
    const admissionId = await draft.admissionId();

    if (!admissionId) {
      fail();
      return;
    }

    await draft.flush();

    if (draft.conflicted()) {
      draft.lock(false);
      setStatus("idle");
      return;
    }

    const settled = await settleWithin({
      ms: GRADING_BOUNDS.timeoutMs,
      request: () => actions.submit({ admissionId, durationMs: draft.durationMs(), text }),
    }).catch(() => null);

    const result = settled?.status === "settled" ? settled.value : null;

    if (!result) {
      fail();
      return;
    }

    draft.graded(result.text);
    await onGraded(result);
  }

  const questionLabel = t({
    description: "[writing-prompt] The essay prompt.",
    message: "Question",
  });

  return (
    <TaskFrame
      aside={{
        children: (
          <>
            <WritingQuestionBody question={essay} />
            <WritingCriteriaSection writing={essay.writing} />
          </>
        ),
        label: questionLabel,
        title: essay.writing.title,
      }}
      beforeExit={() => draft.flush()}
      confirmExit={
        draft.saveFailed
          ? {
              cancel: t("Keep writing"),
              confirm: t("Leave"),
              description: t("It’s kept on this device and saves when you’re back online."),
              title: t("Your answer isn’t saved yet"),
            }
          : null
      }
      exitDialog={TaskExitDialog}
      exitHref={hrefs.exit}
      fit="always"
      footer={
        <>
          <StatusLine saveFailed={draft.saveFailed} status={status} />
          <TaskActions>
            <TaskMainButton
              busy={status === "pending"}
              disabled={!canSend}
              enter="off"
              onClick={() => void send()}
            >
              {rewrite ? t("Grade rewrite") : t("Grade answer")}
            </TaskMainButton>
          </TaskActions>
        </>
      }
      headerEnd={
        <>
          <QuestionDrawer essay={essay} label={questionLabel} />
          <WritingFeedbackMenu itemId={essay.itemId} screen="writing-answer">
            {skip && status !== "pending" && (
              <StudyBlockSkipItem noun={skip.noun} onSelect={() => leaveWith(skip.skip)} />
            )}
          </WritingFeedbackMenu>
        </>
      }
      headerTitle={<TaskHeaderTitle title={label} />}
      progress={{
        bar: (
          <WritingLineCount
            className={cn(TASK_COLUMN_CLASS, "pt-1 pb-2")}
            id={countId}
            text={draft.text}
            writing={essay.writing}
          />
        ),
      }}
    >
      <TaskBody className="min-h-0 pb-4">
        <WritingEditor
          countId={countId}
          label={rewrite ? t("Rewrite what needs work") : t("Your answer")}
          onChange={draft.write}
          readOnly={status === "pending" || skipping}
          text={draft.text}
        />
      </TaskBody>
      <WritingConflictDialog draft={draft} />
    </TaskFrame>
  );
}
