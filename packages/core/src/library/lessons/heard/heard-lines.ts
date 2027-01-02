import { countThings } from "@zoonk/ai/tasks/images/counted-things";
import { checkContentSchema, explanationContentSchema } from "../../steps/contract/teaching-steps";
import { countOutLoud } from "./number-words";

function readHeard(content: unknown) {
  const check = checkContentSchema.safeParse(content).data;

  if (check?.heard) {
    const { image, options, question } = check;
    return { image, lines: [question, ...options.flatMap(({ reason, text }) => [text, reason])] };
  }

  const explanation = explanationContentSchema.safeParse(content).data;
  return explanation?.heard ? { image: explanation.image, lines: [explanation.text] } : null;
}

/** Everything the voice says on a screen, or nothing when it isn't one that's heard. */
export function listHeardLines(content: unknown): string[] {
  return readHeard(content)?.lines ?? [];
}

/**
 * What the voice says as a child touches each thing the screen has to count, in order, or nothing when
 * the screen counts none.
 */
export function listCountLines({
  content,
  language,
}: {
  content: unknown;
  language: string;
}): string[] {
  const counted = readHeard(content)?.image?.counted;
  return counted ? countOutLoud({ language, total: countThings(counted) }) : [];
}
