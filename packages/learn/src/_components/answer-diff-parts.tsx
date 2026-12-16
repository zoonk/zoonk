import { Fragment } from "react";
import { VerdictBarFix, VerdictBarStruck } from "./verdict-bar";

export type AnswerDiffPart = { kind: "right" | "same" | "wrong"; text: string };

/** What the learner wrote with its slips in place: each wrong part struck, then what belongs there. */
export function AnswerDiffParts({ parts }: { parts: readonly AnswerDiffPart[] }) {
  return parts.map((part, index) => {
    const next = parts[index + 1];
    const gap = next && next.kind !== "same" && part.kind !== "same" ? " " : null;
    const key = `${index}-${part.kind}`;

    if (part.kind === "wrong") {
      return (
        <Fragment key={key}>
          <VerdictBarStruck>{part.text}</VerdictBarStruck>
          {gap}
        </Fragment>
      );
    }

    if (part.kind === "right") {
      return (
        <Fragment key={key}>
          <VerdictBarFix>{part.text}</VerdictBarFix>
          {gap}
        </Fragment>
      );
    }

    return <Fragment key={key}>{part.text}</Fragment>;
  });
}
