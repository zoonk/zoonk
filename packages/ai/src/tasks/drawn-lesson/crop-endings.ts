import "server-only";
import { z } from "zod";
import { readJson } from "./answer-blocks";
import { DRAWING_MODEL } from "./draw-lesson";
import { type DrawnCallContext, type DrawnTurn, runDrawnCall } from "./run-drawn-call";

const SYSTEM_PROMPT = "You choose how a drawing is cropped.";

const partSchema = z.tuple([z.number(), z.number(), z.number(), z.number()]);

const answerSchema = z.object({
  looks: z.array(partSchema).default([]),
  parts: z.record(z.string(), partSchema),
  why: z.string(),
});

type Part = z.infer<typeof partSchema>;

/** Rectangles on the drawing, each one `[x, y, width, height]`. */
export type DrawingParts = {
  /** Where each screen that introduces the drawing has the learner look, in their order. */
  looks: readonly Part[];
  /** What shows each ending when it's drawn small, by the ending's id. */
  parts: Readonly<Record<string, Part>>;
};

/** A screen that introduces the drawing: its words, and the drawing as it shows it. */
export type FirstLook = { ruled: Uint8Array; screens: readonly { text: string; title: string }[] };

function quoted(ids: readonly string[]): string {
  return ids.map((id) => `“${id}”`).join(", ");
}

function askLooks(first: FirstLook | null): string {
  if (!first) {
    return "";
  }

  const said = first.screens.map(
    ({ text, title }, index) => `${String(index + 1)}. ${title}: ${text}`,
  );

  return `

The second image is the drawing on the screens that introduce it, one after another, in this order:

${said.join("\n")}

On each of them everything but one rectangle is faded, so the learner looks at what the words are about, and no two screens look the same. In \`looks\`, give that rectangle for each one: all of what it names, with the words written beside it, and nothing it doesn't talk about. When it's really about the whole drawing, give the whole drawing.`;
}

function firstTurn({
  asked,
  first,
  others,
  ruled,
}: {
  asked: readonly string[];
  first: FirstLook | null;
  others: readonly string[];
  ruled: Uint8Array;
}): DrawnTurn {
  const [is, are] = others.length > 1 ? ["they're", "aren't"] : ["it's", "isn't"];

  const rest =
    others.length > 0
      ? ` ${quoted(others)} ${are} in the question: give the same rectangle when what ${is} about can be seen in it, or another one when it can't.`
      : "";

  return {
    images: first ? [ruled, first.ruled] : [ruled],
    role: "user",
    text: `These are the endings of one lesson's drawing, each on a ruler in pixels, with its id under it. In the lesson's last question ${quoted(asked)} are one above the other, each cut down to one part of the panel, in a box 190 wide and 104 high beside its name, without its small words, and the learner taps the one a new situation goes with. The map at the end shows all of them the same way.

Which part of the panel tells these ${String(asked.length)} apart at a glance? One rectangle, the same for each of them.${rest}

A part 190 wide and 104 high is seen at its real size, and one of 380 by 208 at half of it, so take the smallest that still shows the difference and lets them recognize what it is. The box is wide: a part nearly twice as wide as it is high fills it, and a tall one stays small. One at least 2.6 times as wide as it is high gets the whole row under its name instead, a box 330 wide and 84 high, so when what's different is a strip, such as things along a floor, give only the strip. It may cut off what doesn't matter, such as an empty side or a long tail, but never the thing that's different. Leave out the controls, and whatever only says the difference again in another way.${askLooks(first)}

Return only a json block: { "why": "a few words", "parts": { "id": [x, y, width, height], … }${first ? ', "looks": [[x, y, width, height], …]' : ""} }, with every ending in it.`,
  };
}

const SEEN = `This is how your parts look, about twice their real size, with the words that go beside each. Can someone tell them apart at a glance, and see what each one is? Look for something cut in half, a stray piece at an edge, an empty side, or things too small to make out. Return the whole json block again, with better parts where they're needed.`;

/**
 * Which part of the drawing tells the endings apart when it's drawn small, and which one each screen
 * that introduces it is about. Cut by code alone they couldn't be read, so somebody looks, and looks
 * once more at how its parts came out.
 */
export async function cropEndings({
  asked,
  before,
  first,
  others,
  ruled,
  ...context
}: DrawnCallContext & {
  /** The endings in the last question. */
  asked: readonly string[];
  /** Its first answer, and how it came out, for the second look. */
  before?: { crops: DrawingParts; seen: Uint8Array };
  first: FirstLook | null;
  others: readonly string[];
  ruled: Uint8Array;
}): Promise<DrawingParts | null> {
  const turn = firstTurn({ asked, first, others, ruled });

  const { text } = await runDrawnCall({
    ...context,
    model: DRAWING_MODEL,
    reasoning: "low",
    systemPrompt: SYSTEM_PROMPT,
    task: "crop-endings",
    turns: before
      ? [
          turn,
          { role: "assistant", text: JSON.stringify({ ...before.crops, why: "" }) },
          { images: [before.seen], role: "user", text: SEEN },
        ]
      : [turn],
  });

  const answer = answerSchema.safeParse(readJson(text)).data;
  return answer ? { looks: answer.looks, parts: answer.parts } : null;
}
