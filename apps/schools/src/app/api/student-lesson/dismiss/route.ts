import { studentRoute } from "@/lib/lesson/student-route";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { dismissSpokenLine } from "@zoonk/core/schools/language/say-line";

export const POST = studentRoute({
  input: dismissSpokenLine.input,
  name: "dismissSpokenLineRoute",
  refused: { status: "counted" },
  respond: async (sent) => {
    const answer = await changeSchool(dismissSpokenLine, sent);

    return answer.status === "ready" && answer.data.dismissed
      ? { recording: "notWanted", status: "disputed" }
      : { status: "counted" };
  },
});
