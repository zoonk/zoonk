import { type ReactNode } from "react";
import "./question-pages.css";

/**
 * What the learner reads or looks at (`support`) faces their turn. A `question` about it goes with the turn, right over
 * its answers, so a tall text or chart never pushes it off the screen; with nothing to face, it leads.
 * `fillsPage`: the support is worth a side of a tablet (`questionFillsPage`), so it faces the turn there too.
 */
export function QuestionPages({
  children,
  fillsPage = false,
  question,
  readingKey,
  recap,
  support,
}: {
  children: ReactNode;
  fillsPage?: boolean;
  question?: ReactNode;
  readingKey?: string;
  /** Ends the page the learner reads. */
  recap?: ReactNode;
  support?: ReactNode;
}) {
  const lead = support || question;

  if (!lead) {
    return children;
  }

  return (
    <div className="question-pages" data-fills-page={fillsPage ? "" : undefined}>
      <div className="question-reading" key={readingKey}>
        {lead}
        {recap}
      </div>
      <div className="question-turn">
        {support && question}
        {children}
      </div>
    </div>
  );
}
