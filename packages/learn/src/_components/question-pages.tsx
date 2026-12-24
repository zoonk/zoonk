import { type ReactNode } from "react";
import "./question-pages.css";

/** `fillsPage`: the support is worth a side of a tablet (`questionFillsPage`), so it faces the turn there too. */
export function QuestionPages({
  children,
  fillsPage = false,
  readingKey,
  support,
}: {
  children: ReactNode;
  fillsPage?: boolean;
  readingKey?: string;
  support: ReactNode;
}) {
  if (!support) {
    return children;
  }

  return (
    <div className="question-pages" data-fills-page={fillsPage ? "" : undefined}>
      <div className="question-reading" key={readingKey}>
        {support}
      </div>
      <div className="question-turn">{children}</div>
    </div>
  );
}
