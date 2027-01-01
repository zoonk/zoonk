import "server-only";
import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineCapability } from "../../brands/capabilities/define-capability";
import { saveTeamsChange } from "../access/run-teams-capability";
import { toOutcome } from "../access/teams-answer";
import { getTeamsUrl } from "../teams-url";
import { startCourse } from "../trainings/start-course";

/** What a person's own page has words for, said to an AI. */
const REFUSALS: Record<string, string> = {
  documentGone: "documentIds: one of those isn't there anymore. list_work_documents has them.",
  freeUsed:
    "This company has no plan and its free course is used. An owner starts a plan in Zoonk.",
  namedEnough:
    "This company had a lot of courses named today and none of them written. A person writes one, or it waits for tomorrow.",
};

const { documentIds, language, title, words } = startCourse.input.shape;

/** Writing costs money, so it's never an AI's: it answers with the page where a person presses for it. */
export const nameCourse = defineCapability({
  command: "name-course",
  description:
    "Has Zoonk read what a course should teach and name its lessons, which is free. Use it when the person wants Zoonk to write the course; use propose_changes when you write the lessons yourself. The names come within a minute: get_training has them, with stage and about how much writing them costs. No lesson is written until a person presses Write at writeAt: always give them that link.",
  effect: "propose",
  input: z.strictObject({
    documentIds: documentIds.meta({
      description: "The documents it's written from, by the ids list_work_documents answers",
    }),
    language,
    requestId: uuidSchema().meta({
      description: "Make one up for this course. The same one again finds the same course",
    }),
    title,
    words: words.meta({
      description:
        "What people need to be able to do, and every rule the person told you, in their words. May be empty with documentIds",
    }),
  }),
  method: "POST",
  name: "name_course",
  output: z.object({
    trainingId: uuidSchema(),
    writeAt: z
      .url()
      .meta({ description: "Give this to the person: they read the names there and press Write" }),
  }),
  path: "/trainings/named",
  products: ["teams"],
  role: "member",
  run: async (caller, input) => {
    const { slug } = caller;

    // Whoever calls a tool was checked for it already. The page's own action takes no tool's token.
    const answer = await db
      .transaction((tx) => saveTeamsChange(tx, { caller, capability: startCourse, sent: input }))
      // oxlint-disable-next-line zoonk/no-silent-catch -- `toOutcome` throws again what isn't a refusal.
      .catch((error: unknown) => toOutcome(error));

    if (answer.status === "ready") {
      const { trainingId } = startCourse.output.parse(answer.data);
      const writeAt = getTeamsUrl(`/c/${slug}/courses/${trainingId}/draft`);
      return { data: { trainingId, writeAt }, status: "ok" };
    }

    if (answer.status === "invalid") {
      return answer;
    }

    const message =
      answer.status === "refused"
        ? (REFUSALS[answer.reason] ?? answer.reason)
        : "This person's role at the company doesn't make courses.";

    return { message, status: "invalid" };
  },
  summary: "Have a course's lessons named, for a person to have written",
  title: "Name a course",
});
