import { questionFillsPage, questionHasSupport } from "../_utils/fills-page";
import { ItemSupport } from "../questions/item-text";
import { QuestionPages } from "./question-pages";
import { QuestionTitle, type QuestionTitleProps } from "./question-title";

export function QuestionLead({
  children,
  graded = false,
  media,
  question,
  title,
  withTitle = true,
}: {
  children: React.ReactNode;
  graded?: boolean;
  media?: React.ReactNode;
  question: Pick<React.ComponentProps<typeof ItemSupport>, "context" | "image" | "visual"> & {
    entry?: { locale?: string } | null;
    itemId: string;
    question: string;
    set?: { listening?: unknown; text?: string | null } | null;
  };
  title?: QuestionTitleProps;
  withTitle?: boolean;
}) {
  const locale = question.entry?.locale;

  const hasSupport = questionHasSupport(question);

  return (
    <QuestionPages
      fillsPage={questionFillsPage(question)}
      question={
        withTitle && (
          <>
            {!hasSupport && media}
            <QuestionTitle {...title} locale={locale} muted={graded} text={question.question} />
          </>
        )
      }
      readingKey={question.itemId}
      support={
        hasSupport && (
          <>
            {media}
            <ItemSupport
              context={question.context}
              image={question.image}
              locale={locale}
              visual={question.visual}
            />
          </>
        )
      }
    >
      {!hasSupport && !withTitle && media}
      {children}
    </QuestionPages>
  );
}
