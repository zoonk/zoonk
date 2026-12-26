import { studentRoute } from "@/lib/lesson/student-route";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { startLesson } from "@zoonk/core/schools/work/play-lesson";

export const POST = studentRoute({
  input: startLesson.input,
  name: "studentStartRoute",
  refused: { status: "notFound" },
  respond: async (sent) => {
    const started = await changeSchool(startLesson, sent);

    if (started.status === "ready") {
      return { ...started.data, status: "started" };
    }

    // A session that ended may come back, so it's worth another try. It never becomes a guest's.
    return { status: started.status === "signedOut" ? "failed" : "notFound" };
  },
});
