import { studentRoute } from "@/lib/lesson/student-route";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { keepLessonClock } from "@zoonk/core/schools/work/play-lesson";

export const POST = studentRoute({
  input: keepLessonClock.input,
  name: "studentClockRoute",
  refused: { status: "notFound" },
  respond: async (sent) => {
    const moved = await changeSchool(keepLessonClock, sent);
    return moved.status === "ready" ? moved.data : { status: "notFound" };
  },
});
