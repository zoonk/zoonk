"use client";

import { useExtracted } from "next-intl";

type FeedbackKind =
  | "rightAnswer"
  | "missing"
  | "stated"
  | "yourAnswer"
  | "correctAnswer"
  | "corrected"
  | "alsoCorrect"
  | "spelled"
  | "right"
  | "notQuite"
  | "bestReply"
  | "trap"
  | "memory";

export function FeedbackLine({
  children,
  kind,
  labelClassName = "sr-only",
  block = false,
}: {
  children: React.ReactNode;
  kind: FeedbackKind;
  labelClassName?: string;
  block?: boolean;
}) {
  const t = useExtracted();

  const parts = {
    answer: () => (block ? <div dir="auto">{children}</div> : <bdi>{children}</bdi>),
    label: (words: React.ReactNode) => <span className={labelClassName}>{words}</span>,
  };

  switch (kind) {
    case "rightAnswer":
      return t.rich("<label>Right answer:</label> <answer></answer>", parts);
    case "missing":
      return t.rich("<label>Missing:</label> <answer></answer>", parts);
    case "stated":
      return t.rich("<label>Stated:</label> <answer></answer>", parts);
    case "yourAnswer":
      return t.rich("<label>Your answer:</label> <answer></answer>", parts);
    case "correctAnswer":
      return t.rich("<label>Correct answer:</label> <answer></answer>", parts);
    case "corrected":
      return t.rich("<label>Corrected:</label> <answer></answer>", parts);
    case "alsoCorrect":
      return t.rich("<label>Also correct:</label> <answer></answer>", parts);
    case "spelled":
      return t.rich("<label>Spelled:</label> <answer></answer>", parts);
    case "right":
      return t.rich("<label>Right:</label> <answer></answer>", parts);
    case "notQuite":
      return t.rich("<label>Not quite:</label> <answer></answer>", parts);
    case "bestReply":
      return t.rich("<label>Best reply:</label> <answer></answer>", parts);
    case "trap":
      return t.rich("<label>The trap:</label> <answer></answer>", parts);
    case "memory":
      return t.rich("<label>Memory updated:</label> <answer></answer>", parts);
    default:
      return kind satisfies never;
  }
}
