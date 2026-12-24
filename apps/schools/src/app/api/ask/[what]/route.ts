import {
  answerQueryInput,
  answerSchoolQuery,
  askQuestionInput,
  askSchoolQuestion,
} from "@zoonk/core/schools/ask/ask-school-question";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";

const INVALID = { status: "invalid" } as const;

/** A question in somebody's own words, or one of our queries they chose, which asks no model. */
export const POST = appPostRoute<{ what: string }>("askRoute", async (request, { what }) => {
  const body = await readJsonBody(request);

  if (what === "question") {
    const asked = askQuestionInput.safeParse(body);
    return asked.success ? askSchoolQuestion(asked.data) : INVALID;
  }

  const asked = what === "query" ? answerQueryInput.safeParse(body) : null;
  return asked?.success ? answerSchoolQuery(asked.data) : INVALID;
});
