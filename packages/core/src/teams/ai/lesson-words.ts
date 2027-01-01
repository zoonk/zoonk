import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  type CapabilityRefusal,
  defineCapability,
} from "../../brands/capabilities/define-capability";
import { drawnEditsSchema } from "../../brands/courses/drawn-edits-contract";
import { proposeDrawnLesson } from "../../brands/courses/publish-drawn-lesson";
import { getProposalUrl } from "../proposals/proposal-url";
import { openLessonsProposal } from "../proposals/propose";

const MAX_REASON = 500;

type Refused = Exclude<Awaited<ReturnType<typeof proposeDrawnLesson>>, { status: "stored" }>;

/** What the editor shows on the line itself, said to an AI. */
function toRefusal(refused: Refused): CapabilityRefusal {
  switch (refused.status) {
    case "tooManyWaiting":
      return { status: "tooManyWaiting" };
    case "numberLeft": {
      const left = refused.left.map(({ at, number }) => `${at}: ${number}`).join(", ");

      return {
        message: `Its drawing still shows these numbers, so its words and its picture would disagree (${left}). Change the same number in onPicture, or leave it.`,
        status: "invalid",
      };
    }
    case "tooLong":
      return {
        message: `Too long for where they stand on the drawing: ${refused.words.join(", ")}. Say them shorter.`,
        status: "invalid",
      };
    case "changed":
      return {
        message: "Nothing would change, or somebody changed it since. Read get_lesson again.",
        status: "invalid",
      };
    default:
      return {
        message:
          ("message" in refused && refused.message) ||
          "That lesson isn't on a drawing of this company's, or it can't be made with those words. get_lesson has its lines.",
        status: "invalid",
      };
  }
}

const { dropped, lessonId, onPicture, requestKey, said, version } = drawnEditsSchema.shape;

export const suggestLessonWords = defineCapability({
  command: "lesson words",
  description:
    "Suggests other words for a lesson taught on one drawing (`drawn` of get_lesson isn't null): what its screens say, what's written on the picture, and which screens go. The lesson is laid out again with them, so it says at once what doesn't fit. Its drawing stays: for another idea, a person has the lesson written again. Nothing changes until a person approves it at approveAt: always give them that link.",
  effect: "propose",
  input: z.strictObject({
    dropped: dropped.meta({ description: "The `drop` of each screen that goes" }),
    lessonId,
    onPicture: onPicture.meta({
      description: "What the drawing says instead, by what it says now, word for word",
    }),
    reason: z
      .string()
      .trim()
      .max(MAX_REASON)
      .default("")
      .meta({ description: "Why, in a sentence, for whoever approves it" }),
    requestKey: requestKey.meta({
      description: "Make one up for this change. The same one again suggests it once",
    }),
    said: said.meta({ description: "What each line says instead, by its `at`" }),
    version: version.meta({ description: "The version get_lesson answered" }),
  }),
  method: "POST",
  name: "suggest_lesson_words",
  output: z.object({
    approveAt: z
      .url()
      .meta({ description: "Give this to the person: it's where they read and approve it" }),
    batchId: uuidSchema(),
    published: z.literal(false).meta({ description: "Nothing changed yet" }),
  }),
  path: "/lesson-words",
  products: ["teams"],
  role: "member",
  run: async (caller, input) => {
    const answer = await proposeDrawnLesson(caller, input);

    if (answer.status !== "stored") {
      return toRefusal(answer);
    }

    const { batchId } = answer;
    await openLessonsProposal({ batchId, caller });

    return {
      data: {
        approveAt: getProposalUrl({ address: caller.slug, id: batchId }),
        batchId,
        published: false as const,
      },
      status: "ok",
    };
  },
  summary: "Suggest other words for a lesson and its picture",
  title: "Change a lesson's words",
});
