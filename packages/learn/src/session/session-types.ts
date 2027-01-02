import { type LessonStepCheckResult } from "@zoonk/core/lesson-player/contract";
import { type studyBlockSchema } from "@zoonk/core/sessions/block-view-contract";
import { type StudyBlockCompletionView } from "@zoonk/core/sessions/completion-contract";
import { type QuestionAnswer, type StudyAnswerResult } from "@zoonk/core/sessions/contract";
import { type StudyBlockResult } from "@zoonk/core/sessions/get-study-block";
import { type ReactNode } from "react";
import { type z } from "zod";

export type StudyBlock = z.infer<typeof studyBlockSchema>;

/** Never carries the answers. */
export type StudyBlockDetail = Extract<StudyBlockResult, { status: "ready" }>["detail"];

export type StudyQuestion = StudyBlockDetail["questions"][number];

export type BlockScreenRenderer = (props: {
  itemId: string;
  /** Its verdict is in, so the question's segment takes its color: none for a `blank` one. */
  onAnswered: (answer: { blank: boolean; isCorrect: boolean }) => void;
  onDone: () => void;
  /** The learner can neither say nor hear what it asks today, so its question is asked as it is. */
  onUnplayable: () => void;
  screen: NonNullable<StudyQuestion["screen"]>;
}) => ReactNode;

export type StudyAnswerFeedback = Extract<StudyAnswerResult, { status: "ready" }>["feedback"];

export type StudyMomentView = StudyBlockCompletionView;

/** What a story goes on to, with the offers only a block's own result makes. */
export type StoryMoment = Pick<StudyMomentView, "goalId"> &
  Partial<Pick<StudyMomentView, "finishedChapter" | "goalNext" | "held">>;

export type StudyQuestionAnswer = QuestionAnswer;

export type StudyAnswerOutcome =
  | { feedback: StudyAnswerFeedback; status: "answered" }
  | { status: "alreadyAnswered" | "blockNotActive" }
  | { status: "failed" };

export type ScreenAnswerOutcome =
  | { result: LessonStepCheckResult; status: "answered" }
  | { status: "alreadyAnswered" | "blockNotActive" }
  | { status: "failed" };

export type StudyFinishOutcome =
  | { moment: StudyMomentView; status: "finished" }
  | { status: "failed" };

/** A run of questions may also end with no moment to tell, for a host that shows an end of its own. */
export type QuestionsFinishOutcome = StudyFinishOutcome | { moment: null; status: "finished" };

/** As saved: `generating` is a claim only the API's readiness can confirm. */
export type LessonStatus = NonNullable<StudyBlock["lesson"]>["status"];

/** A non-null `generationId` is a run the API confirmed alive. */
export type LessonReadiness = {
  generationId: string | null;
  setAside: boolean;
  status: LessonStatus;
};
