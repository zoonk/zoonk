import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityExpected } from "@zoonk/core/library/activities/activity-expected-answer";
import {
  type ActivityContentFor,
  type ActivityStepContent,
  type ActivityTemplateId,
} from "@zoonk/core/library/activities/activity-templates";
import { type ComponentType, type ReactNode } from "react";

export type ActivityPhase = "answering" | "checked" | "explore";

type ActivityRendererSharedProps = {
  /** Controlled by the player reducer; renderers must not own a second answer state. */
  answer: ActivityAnswer | null;
  expected: ActivityExpected | null;
  labelId: string;
  onAnswerChange: (answer: ActivityAnswer | null) => void;
  phase: ActivityPhase;
};

/** Render only the canvas; ActivityStep owns the prompt, check, data note and feedback. */
export type ActivityRendererProps<TId extends ActivityTemplateId> = ActivityRendererSharedProps & {
  content: ActivityContentFor<TId>;
};

export type ActivityRenderer<TId extends ActivityTemplateId> = ComponentType<
  ActivityRendererProps<TId>
>;

export type AnyActivityRendererProps = ActivityRendererSharedProps & {
  content: ActivityStepContent;
};

/** A checked activity as Explain's panel reads it. */
export type ActivityCheckedProps<TId extends ActivityTemplateId> = {
  answer: ActivityAnswer | null;
  content: ActivityContentFor<TId>;
  isCorrect: boolean;
};

export type AnyActivityCheckedProps = {
  answer: ActivityAnswer | null;
  content: ActivityStepContent;
  isCorrect: boolean;
};

export type ActivityStepProps = {
  /** Drawn under the board, such as what a situation's rule gives as it's built. */
  after?: ReactNode;
  answer: ActivityAnswer | null;
  /** Marks on choice options by id, such as the move a way back's learner made last time. */
  choiceTags?: Readonly<Record<string, ReactNode>>;
  content: ActivityStepContent;
  picture: ReactNode;
  isCorrect: boolean | null;
  isLocked?: boolean;
  onAnswerChange: (answer: ActivityAnswer | null) => void;
  phase: Exclude<ActivityPhase, "explore">;
};
