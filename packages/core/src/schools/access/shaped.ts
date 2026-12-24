import { z } from "zod";

/** What our own code already made and checked, whose full shape the API's contract knows by this name. */
export type ShapeName =
  | "GivenLessonRun"
  | "PlayableLesson"
  | "PracticeFeedback"
  | "PracticeQuestion"
  | "QuestionSupport"
  | "RoomQuestion"
  | "RoomQuestionView"
  | "ShownQuestion"
  | "TestQuestion";

/** Passed on as it is. The name is only for the contract the phone apps are made from. */
export function shaped<Value>(shape: ShapeName) {
  return z.custom<Value>().meta({ shape });
}
