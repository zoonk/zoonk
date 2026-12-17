import { cn } from "@zoonk/ui/lib/utils";
import { Fragment } from "react";

export type AnswerDiffPart = { kind: "right" | "same" | "wrong"; text: string };

/** Inside the answer: the word the learner got wrong, struck. */
export function AnswerDiffStruck({ className, ...props }: React.ComponentProps<"del">) {
  return (
    <del className={cn("text-destructive-text font-medium line-through", className)} {...props} />
  );
}

/** Inside the answer: the word that replaces it. */
export function AnswerDiffFix({ className, ...props }: React.ComponentProps<"ins">) {
  return (
    <ins
      className={cn(
        "bg-success/15 text-success-text rounded-sm box-decoration-clone px-1 no-underline",
        className,
      )}
      {...props}
    />
  );
}

export function AnswerDiffParts({ parts }: { parts: readonly AnswerDiffPart[] }) {
  return parts.map((part, index) => {
    const next = parts[index + 1];
    const gap = next && next.kind !== "same" && part.kind !== "same" ? " " : null;
    const key = `${index}-${part.kind}`;

    if (part.kind === "wrong") {
      return (
        <Fragment key={key}>
          <AnswerDiffStruck>{part.text}</AnswerDiffStruck>
          {gap}
        </Fragment>
      );
    }

    if (part.kind === "right") {
      return (
        <Fragment key={key}>
          <AnswerDiffFix>{part.text}</AnswerDiffFix>
          {gap}
        </Fragment>
      );
    }

    return <Fragment key={key}>{part.text}</Fragment>;
  });
}
