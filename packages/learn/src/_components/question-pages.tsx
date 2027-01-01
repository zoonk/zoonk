"use client";

import { type ReactNode, createContext, use } from "react";
import "./question-pages.css";

/** Where the screen's content comes from. It ends the page the learner reads; in one column the screen draws it last. */
export const QuestionSourceContext = createContext<ReactNode>(null);

/** For a host that places the two pages itself, such as a lesson inside someone else's page. */
export const QuestionPagesContext = createContext<
  ((pages: { reading: ReactNode; turn: ReactNode }) => ReactNode) | null
>(null);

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
  const source = use(QuestionSourceContext);
  const placePages = use(QuestionPagesContext);

  if (!lead) {
    return children;
  }

  if (placePages) {
    return placePages({
      reading: (
        <>
          {lead}
          {recap}
        </>
      ),
      turn: (
        <>
          {support && question}
          {children}
        </>
      ),
    });
  }

  return (
    <div className="question-pages" data-fills-page={fillsPage ? "" : undefined}>
      <div className="question-reading" key={readingKey}>
        {lead}
        {recap}
        {source && <div className="question-source">{source}</div>}
      </div>
      <div className="question-turn">
        {support && question}
        {children}
      </div>
    </div>
  );
}
