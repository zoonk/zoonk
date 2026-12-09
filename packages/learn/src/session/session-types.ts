import { type LessonStepCheckResult } from "@zoonk/core/lesson-player/contract";
import { type StudyBlockCompletionView } from "@zoonk/core/sessions/completion-contract";
import { type QuestionAnswer, type StudyAnswerResult } from "@zoonk/core/sessions/contract";
import { type DayBlockView, type DayView } from "@zoonk/core/sessions/day-view";
import { type StudyBlockResult } from "@zoonk/core/sessions/get-study-block";
import { type StudySessionResult } from "@zoonk/core/sessions/get-study-session";
import { type ReactNode } from "react";

export type StudySession = Extract<StudySessionResult, { status: "ready" }>["session"];

export type StudyBlock = StudySession["blocks"][number];

export type StudyDay = DayView;

export type DayStep = StudyBlock | DayBlockView;

/** Never carries the answers. */
export type StudyBlockDetail = Extract<StudyBlockResult, { status: "ready" }>["detail"];

export type StudyQuestion = StudyBlockDetail["questions"][number];

export type StudySayIt = NonNullable<StudyBlockDetail["sayIt"]>;

export type SayItRenderer = (props: {
  onDone: (answer: { isCorrect: boolean }) => void;
  sayIt: StudySayIt;
}) => ReactNode;

export type StudyAnswerFeedback = Extract<StudyAnswerResult, { status: "ready" }>["feedback"];

export type StudyMomentView = StudyBlockCompletionView;

/** What a story goes on to, with the offers only a block's own result makes. */
export type StoryMoment = Pick<StudyMomentView, "goalId"> &
  Partial<Pick<StudyMomentView, "finishedChapter" | "goalNext" | "held" | "testOutOffer">>;

export type StudyQuestionAnswer = QuestionAnswer;

export type StudyAnswerOutcome =
  | { feedback: StudyAnswerFeedback; status: "answered" }
  | { status: "alreadyAnswered" | "blockNotActive" }
  | { status: "failed" };

export type SayItListenOutcome =
  | { result: LessonStepCheckResult; status: "answered" }
  | { status: "alreadyAnswered" | "blockNotActive" }
  | { status: "failed" };

export type StudyFinishOutcome =
  | { moment: StudyMomentView; status: "finished" }
  | { status: "failed" };

/** As saved: `generating` is a claim only the API's readiness can confirm. */
export type LessonStatus = NonNullable<StudyBlock["lesson"]>["status"];

/** A non-null `generationId` is a run the API confirmed alive. */
export type LessonReadiness = {
  generationId: string | null;
  setAside: boolean;
  status: LessonStatus;
};
