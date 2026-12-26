import { z } from "zod";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { type StudyAnswerResult } from "../../sessions/contract";
import { type RoomQuestion, type RoomQuestionView } from "../room/room-set";
import { type ShownTestQuestion } from "../tests/own-questions";
import { type showQuestion } from "../work/show-question";
import { type GivenLessonRun } from "../work/start-lesson";

type ShownQuestion = ReturnType<typeof showQuestion>;

/** What our own code already made and checked, whose full shape the API's contract knows by this name. */
export type Shapes = {
  GivenLessonRun: GivenLessonRun;
  PlayableLesson: PlayableLibraryLesson;
  PracticeFeedback: Extract<StudyAnswerResult, { status: "ready" }>["feedback"];
  PracticeQuestion: ShownQuestion & { answered: { isCorrect: boolean } | null };
  QuestionSupport: Pick<ShownQuestion, "context" | "image" | "visual">;
  RoomQuestion: RoomQuestion;
  RoomQuestionView: RoomQuestionView;
  ShownQuestion: ShownQuestion;
  TestQuestion: ShownTestQuestion;
};

/** Passed on as it is. The name is only for the contract the phone apps are made from. */
export function shaped<Name extends keyof Shapes>(shape: Name) {
  return z.custom<Shapes[Name]>().meta({ shape });
}
