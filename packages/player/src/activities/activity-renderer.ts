import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityExpected } from "@zoonk/core/library/activities/activity-expected-answer";
import { type ActivityReadings } from "@zoonk/core/library/activities/activity-readings";
import {
  type ActivityContentFor,
  type ActivityStepContent,
  type ActivityTemplateId,
} from "@zoonk/core/library/activities/activity-templates";
import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { type ComponentType } from "react";

export type ActivityPhase = "answering" | "checked" | "explore";

type ActivityRendererSharedProps = {
  readings?: ActivityReadings;
  answer: ActivityAnswer | null;
  expected: ActivityExpected | null;
  isCorrect?: boolean | null;
  labelId: string;
  onAnswerChange: (answer: ActivityAnswer | null) => void;
  phase: ActivityPhase;
  /** A practice's turn draws the tool still: only what the turn is about, with no controls of its own. */
  preview?: boolean;
  /** Set only for `play`: core draws and times it, so a renderer holds no music theory. */
  score?: PlayScore;
  showsDebrief?: boolean;
};

/** Render only the canvas; ActivityStep owns the prompt, check, data note and feedback. */
export type ActivityRendererProps<TId extends ActivityTemplateId> = ActivityRendererSharedProps & {
  content: ActivityContentFor<TId>;
};

export type ActivityRenderer<TId extends ActivityTemplateId> = ComponentType<
  ActivityRendererProps<TId>
>;

export type AnyActivityRendererProps = ActivityRendererProps<ActivityTemplateId>;

/** A checked activity as Explain's panel reads it. */
export type ActivityCheckedProps<TId extends ActivityTemplateId> = {
  answer: ActivityAnswer | null;
  content: ActivityContentFor<TId>;
  expected?: ActivityExpected | null;
  isCorrect: boolean;
};

export type AnyActivityCheckedProps = ActivityCheckedProps<ActivityTemplateId>;

export type ActivityStepProps = {
  expected?: ActivityExpected | null;
  readings?: ActivityReadings;
  answer: ActivityAnswer | null;
  content: ActivityStepContent;
  /** Whether `picture` draws one, or holds its place. */
  hasPicture?: boolean;
  picture: React.ReactNode;
  before?: React.ReactNode;
  after?: React.ReactNode;
  title?: string | ((id: string) => React.ReactNode);
  recap?: React.ReactNode;
  isCorrect: boolean | null;
  isLocked?: boolean;
  score?: PlayScore;
  onAnswerChange: (answer: ActivityAnswer | null) => void;
  phase: Exclude<ActivityPhase, "explore">;
};
