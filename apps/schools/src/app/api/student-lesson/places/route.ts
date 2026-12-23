import { studentRoute } from "@/lib/lesson/student-route";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { keepLessonPlace } from "@zoonk/core/schools/work/play-lesson";

export const POST = studentRoute({
  input: keepLessonPlace.input,
  name: "studentPlaceRoute",
  refused: { status: "notFound" },
  respond: async (sent) => {
    const kept = await changeSchool(keepLessonPlace, sent);
    return kept.status === "ready" ? kept.data : { status: "notFound" };
  },
});
