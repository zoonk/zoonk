import { z } from "zod";

/** What stands for the student in the prompt and in what comes back. Their name never leaves the school. */
const NAME = "NAME";
const NAME_TOKEN = /\bNAME\b/gu;
const NUMBER = /\d+(?:[.,]\d+)?/gu;
const DASH = /\s*[—–]\s*/gu;
const FEWEST_SENTENCES = 2;

export const reportCommentSchema = z.object({
  sentences: z.array(
    z.object({
      factIds: z.array(z.string()).describe("The facts this sentence comes from"),
      text: z.string().describe("One sentence, with NAME where the first name goes"),
    }),
  ),
});

export type ReportCommentSchema = z.infer<typeof reportCommentSchema>;

/** One fact as the model reads it. */
export type ReportCommentFact = { id: string } & (
  | { count: string; is: "homework" }
  | { is: "mark"; result: string; title: string }
  | { how: "sortedOut" | "strong" | "working"; is: "skill"; month: string | null; name: string }
);

/** Takes the student's own names out of whatever a teacher typed, such as "Ben's poster". */
export function hideNames({ names, text }: { names: readonly string[]; text: string }): string {
  return names
    .filter((name) => name.length > 1)
    .toSorted((a, b) => b.length - a.length)
    .reduce(
      (found, name) =>
        found.replaceAll(
          new RegExp(String.raw`(?<!\p{L})${RegExp.escape(name)}(?!\p{L})`, "giu"),
          NAME,
        ),
      text,
    );
}

/**
 * The draft a teacher sees. A sentence that names no fact of this student, or a number none of its facts has,
 * is left out: it could only be made up. Null when too little is left to be a comment.
 */
export function toReportComment({
  draft: { sentences },
  facts,
  name,
}: {
  draft: ReportCommentSchema;
  facts: readonly ReportCommentFact[];
  name: string;
}): string | null {
  const known = new Map(facts.map((fact) => [fact.id, JSON.stringify(fact)]));

  const kept = sentences.filter(({ factIds, text }) => {
    const sources = factIds.flatMap((id) => known.get(id) ?? []);
    const numbers = text.match(NUMBER) ?? [];

    return (
      sources.length > 0 &&
      text.trim() !== "" &&
      numbers.every((number) => sources.some((source) => source.includes(number)))
    );
  });

  return kept.length < Math.min(FEWEST_SENTENCES, facts.length)
    ? null
    : kept
        .map(({ text }) => text.trim().replaceAll(DASH, ", ").replaceAll(NAME_TOKEN, name))
        .join(" ");
}
