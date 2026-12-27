import { checkContentSchema, explanationContentSchema } from "../../steps/contract/teaching-steps";

/** Everything the voice says on a screen, or nothing when it isn't one that's heard. */
export function listHeardLines(content: unknown): string[] {
  const check = checkContentSchema.safeParse(content).data;

  if (check?.heard) {
    return [check.question, ...check.options.flatMap(({ reason, text }) => [text, reason])];
  }

  const explanation = explanationContentSchema.safeParse(content).data;
  return explanation?.heard ? [explanation.text] : [];
}
