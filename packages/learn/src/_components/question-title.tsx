import { cn } from "@zoonk/ui/lib/utils";
import { questionFillsPage, questionHasSupport } from "../_utils/fills-page";
import { QUESTION_FOCUS_CLASS } from "../questions/focus-question";
import { ItemStem, ItemSupport } from "../questions/item-text";
import { QuestionPages } from "./question-pages";

const QUESTION_TITLE_CLASS =
  "text-foreground text-xl leading-[1.35] font-semibold tracking-[-0.02em]";

export type QuestionTitleProps = Pick<
  React.ComponentProps<typeof QuestionTitle>,
  "heading" | "ref" | "tabIndex"
>;

/**
 * A question's title, one size everywhere a question is asked. `text` is the question as written,
 * with its math and line breaks; `children` is a title a screen composes itself. `heading={false}`
 * draws a sentence in the title's type that isn't the screen's heading.
 */
export function QuestionTitle({
  children,
  className,
  heading = "h2",
  locale,
  muted = false,
  text,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  children?: React.ReactNode;
  heading?: false | "h1" | "h2";
  locale?: string;
  muted?: boolean;
  text?: string;
}) {
  const titleClass = cn(
    QUESTION_TITLE_CLASS,
    QUESTION_FOCUS_CLASS,
    muted && "text-muted-foreground",
    className,
  );

  if (text !== undefined) {
    return (
      <div className={titleClass} data-slot="question-title" {...props}>
        <ItemStem heading={heading} locale={locale} text={text} />
      </div>
    );
  }

  const Tag = heading || "p";

  return (
    <Tag className={titleClass} data-slot="question-title" {...props}>
      {children}
    </Tag>
  );
}

export function QuestionLead({
  children,
  graded = false,
  media,
  question,
  tabIndex,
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
  tabIndex?: number;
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
            <QuestionTitle
              locale={locale}
              muted={graded}
              tabIndex={tabIndex}
              text={question.question}
            />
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
