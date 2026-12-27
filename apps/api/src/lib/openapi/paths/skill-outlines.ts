import { skillOutlineSchema } from "@zoonk/core/lookahead/skill-outline-contract";
import { z } from "zod";
import { goalSkillPathParamsSchema } from "../schemas/paths";
import {
  authenticatedResourceErrors,
  errorResponse,
  guestRefusalResponse,
  jsonResponse,
  paymentRequiredResponse,
  tooManyRequestsResponse,
} from "../schemas/responses";
import { skillOutlineGenerationSchema } from "../schemas/skill-outlines";

export const skillOutlinePaths = {
  "/goals/{goalId}/skills/{skillId}/outline": {
    get: {
      description:
        "A topic of the goal's plan as its lesson plan stands. The plan outlines a topic's lessons as the learner gets close (the current block of lessons and the two after it); a topic further away shows what the plan knows (its lesson count on the syllabus) until its course is outlined. `ready` lists the chapters that teach it; `writing` means the learner asked for it and it's being written; `available` means nothing is written yet, and POST `/goals/{goalId}/skills/{skillId}/outline/generations` writes it now. A skill outside the goal's plan isn't found.",
      operationId: "getSkillOutline",
      requestParams: { path: goalSkillPathParamsSchema },
      responses: {
        "200": jsonResponse(skillOutlineSchema, "The topic's lesson plan"),
        ...authenticatedResourceErrors,
      },
      summary: "Get a far topic's lesson plan",
    },
  },
  "/goals/{goalId}/skills/{skillId}/outline/generations": {
    post: {
      description:
        "Writes a far topic's lesson plan when the learner asks to see it (never on a screen view). `ready` when its chapters exist. Otherwise the outline of its course's level band is written (its other topics in the plan come with it, the chapter teaching this one first, about half a minute) and the answer is 202; it's shared Library content, so the next learner of the course gets it free. Another request while the learner's last one for the topic is still being written starts nothing and is 202 without a `generationId`; another learner's outline running on the same course doesn't hold it back. A new one counts once per topic toward the learner's lesson plans (`resource: outline`: three a day and ten a month on the free plan, one for a guest, fair use with Plus), and asking again after its run failed counts only toward the day's AI budget, so a refusal is `SLOW_DOWN` or `USAGE_LIMIT_REACHED`.",
      operationId: "createSkillOutlineGeneration",
      requestParams: { path: goalSkillPathParamsSchema },
      responses: {
        "200": jsonResponse(skillOutlineGenerationSchema, "The topic's chapters exist"),
        "202": {
          content: { "application/json": { schema: skillOutlineGenerationSchema } },
          description: "Its lesson plan is being written",
          headers: z.object({
            Location: z
              .string()
              .optional()
              .meta({
                description:
                  "The run's status URL, when this request started one: GET /generations/{generationId}",
              }),
          }),
        },
        ...authenticatedResourceErrors,
        "402": paymentRequiredResponse,
        "403": guestRefusalResponse,
        "422": errorResponse(
          "The plan has nothing left to write for the topic: studied, settled or left out",
        ),
        "429": tooManyRequestsResponse,
      },
      summary: "Write a far topic's lesson plan",
    },
  },
};
