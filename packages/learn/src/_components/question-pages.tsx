import { type ReactNode } from "react";
import "./question-pages.css";

export function QuestionPages({
  children,
  readingKey,
  support,
}: {
  children: ReactNode;
  readingKey?: string;
  support: ReactNode;
}) {
  if (!support) {
    return children;
  }

  return (
    <div className="question-pages">
      <div className="question-reading" key={readingKey}>
        {support}
      </div>
      <div className="question-turn">{children}</div>
    </div>
  );
}
