import "server-only";
import { z } from "zod";
import { readJson } from "./answer-blocks";
import { DRAWING_MODEL } from "./draw-lesson";
import { type DrawnCallContext, type DrawnTurn, runDrawnCall } from "./run-drawn-call";

const SYSTEM_PROMPT = "You choose how a drawing is cropped.";

const partSchema = z.tuple([z.number(), z.number(), z.number(), z.number()]);
const answerSchema = z.object({ parts: z.record(z.string(), partSchema), why: z.string() });

/** `[x, y, width, height]` on the drawing, by the ending's id. */
export type EndingParts = Record<string, z.infer<typeof partSchema>>;

function quoted(ids: readonly string[]): string {
  return ids.map((id) => `“${id}”`).join(", ");
}

function firstTurn({
  asked,
  others,
  ruled,
}: {
  asked: readonly string[];
  others: readonly string[];
  ruled: Uint8Array;
}): DrawnTurn {
  const [is, are] = others.length > 1 ? ["they're", "aren't"] : ["it's", "isn't"];

  const rest =
    others.length > 0
      ? ` ${quoted(others)} ${are} in the question: give the same rectangle when what ${is} about can be seen in it, or another one when it can't.`
      : "";

  return {
    images: [ruled],
    role: "user",
    text: `These are the endings of one lesson's drawing, each on a ruler in pixels, with its id under it. In the lesson's last question ${quoted(asked)} are side by side, each cut down to one small part of the panel, in a box 92 wide and 72 high, without its small words, and the learner taps the one a new situation goes with. The map at the end shows all of them the same way.

Which part of the panel tells these ${String(asked.length)} apart at a glance? One rectangle, the same for each of them.${rest}

A part 90 wide and 70 high is seen at its real size, and one of 180 by 140 at half of it, so take the smallest that still shows the difference and lets them recognize what it is. It may cut off what doesn't matter, such as an empty side or a long tail, but never the thing that's different. Leave out the controls, and whatever only says the difference again in another way.

Return only a json block: { "why": "a few words", "parts": { "id": [x, y, width, height], … } }, with every ending in it.`,
  };
}

const SEEN = `This is how your parts look, about twice their real size, with the words that go under each. Can someone tell them apart at a glance, and see what each one is? Look for something cut in half, a stray piece at an edge, an empty side, or things too small to make out. Return the whole json block again, with better parts where they're needed.`;

/**
 * Which part of the drawing tells the endings apart when it's drawn small. Cut by code alone they
 * couldn't be read, so somebody looks, and looks once more at how its parts came out.
 */
export async function cropEndings({
  asked,
  before,
  others,
  ruled,
  ...context
}: DrawnCallContext & {
  /** The endings in the last question. */
  asked: readonly string[];
  /** Its first answer, and how it came out, for the second look. */
  before?: { parts: EndingParts; seen: Uint8Array };
  others: readonly string[];
  ruled: Uint8Array;
}): Promise<EndingParts | null> {
  const first = firstTurn({ asked, others, ruled });

  const { text } = await runDrawnCall({
    ...context,
    model: DRAWING_MODEL,
    reasoning: "low",
    systemPrompt: SYSTEM_PROMPT,
    task: "crop-endings",
    turns: before
      ? [
          first,
          { role: "assistant", text: JSON.stringify({ parts: before.parts, why: "" }) },
          { images: [before.seen], role: "user", text: SEEN },
        ]
      : [first],
  });

  return answerSchema.safeParse(readJson(text)).data?.parts ?? null;
}
