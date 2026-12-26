import { studentRoute } from "@/lib/lesson/student-route";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { openNextLesson } from "@zoonk/core/schools/work/play-lesson";

export const POST = studentRoute({
  input: openNextLesson.input,
  name: "studentNextLessonRoute",
  refused: { assignmentId: null },
  respond: async (sent) => {
    const opened = await changeSchool(openNextLesson, sent);
    return { assignmentId: opened.status === "ready" ? opened.data.assignmentId : null };
  },
});
