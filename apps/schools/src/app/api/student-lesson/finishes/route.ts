import { studentRoute } from "@/lib/lesson/student-route";
import { finishLesson } from "@zoonk/core/schools/work/play-lesson";
import { finishStudentLesson } from "@zoonk/core/schools/work/student-lesson";
import { uuidSchema } from "@zoonk/utils/uuid-schema";

export const POST = studentRoute({
  input: finishLesson.input.extend({
    classSubjectId: uuidSchema(),
    courseId: uuidSchema().nullable(),
  }),
  name: "studentFinishRoute",
  refused: { status: "failed" },
  respond: finishStudentLesson,
});
