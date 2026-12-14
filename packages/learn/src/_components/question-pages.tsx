import { type ComponentProps, type ReactNode } from "react";
import { ItemSupport } from "../questions/item-text";
import "./question-pages.css";

type Item = ComponentProps<typeof ItemSupport> & {
  itemId: string;
  set?: { listening?: unknown; text?: string | null } | null;
};

export function ItemPages({
  children,
  media,
  question,
}: {
  children: ReactNode;
  media?: ReactNode;
  question: Item | null;
}) {
  if (!question) {
    return (
      <>
        {media}
        {children}
      </>
    );
  }

  const passage =
    question.context?.trim() || (!question.set?.listening && question.set?.text?.trim());

  const support = (
    <>
      {media}
      <ItemSupport context={question.context} image={question.image} visual={question.visual} />
    </>
  );

  if (!passage) {
    return (
      <>
        {support}
        {children}
      </>
    );
  }

  return (
    <QuestionPages support={support} readingKey={question.itemId}>
      {children}
    </QuestionPages>
  );
}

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
