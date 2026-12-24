import { studentRoute } from "@/lib/lesson/student-route";
import { answerGivenLesson } from "@zoonk/core/schools/work/play-lesson";
import { checkStudentAnswer } from "@zoonk/core/schools/work/student-lesson";

export const POST = studentRoute({
  input: answerGivenLesson.input,
  name: "studentAnswerRoute",
  refused: { status: "refused" },
  respond: checkStudentAnswer,
});
