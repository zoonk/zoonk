import { type EssayDraft, type EssayView } from "@zoonk/core/exams/essays/essay-contract";
import {
  type WritingDraft,
  type WritingTaskSummary,
} from "@zoonk/core/exams/essays/writing-contract";
import { type WritingTaskPlace } from "./writing-header";

export type WritingStartAnswer =
  | { admissionId: string; status: "ready" }
  | { generationId: string; status: "writing"; unit?: WritingTaskSummary["unit"] }
  | { returnsOn: string; status: "limitReached"; task?: WritingTaskSummary }
  | { status: "failed" | "signUpRequired" | "taskRemoved" };

export type WritingDraftAnswer =
  | { draft: Pick<WritingDraft, "revision" | "text">; status: "conflict" | "saved" }
  | { status: "closed" | "failed" };

/** Null when it couldn't be graded; sending the same admission again replays its grade. */
type WritingSubmitAnswer = EssayDraft | null;

export type WritingActions = {
  /** Calls onFinished when completion is recorded, then says whether the learner moved on. */
  finish: (onFinished: () => void) => Promise<boolean>;
  /** `keepalive`: the page is going away, so the request must outlive it. */
  saveDraft: (draft: WritingDraft, options: { keepalive: boolean }) => Promise<WritingDraftAnswer>;
  /** A rewrite names the graded answer it starts from; anything else replays the block's start. */
  start: (input: { previousAttemptId?: string }) => Promise<WritingStartAnswer>;
  submit: (input: {
    admissionId: string;
    durationMs: number;
    text: string;
  }) => Promise<WritingSubmitAnswer>;
};

export type WrittenEssay = EssayView;

/** What a refusal lists for tomorrow: the task by its name and its time. */
export type TomorrowTask = {
  minutes: number | null;
  title: string | null;
  unit?: WritingTaskSummary["unit"];
  writingTask?: WritingTaskPlace | null;
};
