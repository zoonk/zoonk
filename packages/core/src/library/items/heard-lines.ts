import { countThings } from "@zoonk/ai/tasks/images/counted-things";
import { countOutLoud } from "../lessons/heard/number-words";
import { type HeardPicture } from "./item-content";

/** Everything a question says: itself, each answer, each reason, and the numbers of what there is to count. */
export function listQuestionLines({
  language,
  question: { heard, options, question },
}: {
  language: string;
  question: {
    heard?: { picture: HeardPicture | null };
    options: readonly { reason: string; text: string }[];
    question: string;
  };
}): string[] {
  const counted = heard?.picture?.counted;

  return [
    question,
    ...options.flatMap(({ reason, text }) => [text, reason]),
    ...(counted ? countOutLoud({ language, total: countThings(counted) }) : []),
  ];
}
