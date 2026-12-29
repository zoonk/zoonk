import { cn } from "@zoonk/ui/lib/utils";
import { Fragment } from "react";

export type AnswerDiffPart = { kind: "right" | "same" | "wrong"; text: string };

function AnswerDiffStruck(props: React.ComponentProps<"del">) {
  return <del className="text-destructive-text font-medium line-through" {...props} />;
}

export function AnswerDiffFix(props: React.ComponentProps<"ins">) {
  return (
    <ins
      className="bg-success/15 text-success-text rounded-sm box-decoration-clone px-1 no-underline"
      {...props}
    />
  );
}

/** Longer than this, a pair wraps inside like the sentence it's in. */
const SHORT_PAIR = 32;

/** What was wrong, then what belongs there: a short pair moves to the next line whole. */
export function AnswerDiffPair({ right, wrong }: { right: string; wrong: string }) {
  const short = wrong.length + right.length <= SHORT_PAIR;

  return (
    <span className={cn(short && "inline-block max-w-full")}>
      <AnswerDiffStruck>{wrong}</AnswerDiffStruck> <AnswerDiffFix>{right}</AnswerDiffFix>
    </span>
  );
}

export function AnswerDiffParts({ parts }: { parts: readonly AnswerDiffPart[] }) {
  return parts.map((part, index) => {
    const key = `${index}-${part.kind}`;
    const next = parts[index + 1];
    const previous = parts[index - 1];

    if (part.kind === "same") {
      return <Fragment key={key}>{part.text}</Fragment>;
    }

    if (part.kind === "right") {
      return previous?.kind === "wrong" ? null : (
        <AnswerDiffFix key={key}>{part.text}</AnswerDiffFix>
      );
    }

    return (
      <Fragment key={key}>
        {previous?.kind === "right" && " "}
        {next?.kind === "right" ? (
          <AnswerDiffPair right={next.text} wrong={part.text} />
        ) : (
          <AnswerDiffStruck>{part.text}</AnswerDiffStruck>
        )}
      </Fragment>
    );
  });
}
