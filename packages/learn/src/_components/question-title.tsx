import { cn } from "@zoonk/ui/lib/utils";
import { QUESTION_FOCUS_CLASS } from "../questions/focus-question";
import { ItemStem, ItemSupport } from "../questions/item-text";

const QUESTION_TITLE_CLASS =
  "text-foreground in-data-[phase=feedback]:text-muted-foreground text-xl leading-[1.35] font-semibold tracking-[-0.02em]";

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
  graded = false,
  question,
  withTitle = true,
}: {
  graded?: boolean;
  question: Pick<React.ComponentProps<typeof ItemSupport>, "context" | "image" | "visual"> & {
    entry: { locale?: string } | null;
    question: string;
  };
  withTitle?: boolean;
}) {
  const locale = question.entry?.locale;

  return (
    <>
      <ItemSupport
        context={question.context}
        image={question.image}
        locale={locale}
        visual={question.visual}
      />
      {withTitle && <QuestionTitle locale={locale} muted={graded} text={question.question} />}
    </>
  );
}
