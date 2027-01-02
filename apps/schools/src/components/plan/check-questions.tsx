import { type PlanContent } from "@zoonk/core/schools/library/plan-content";
import { BoardText } from "@zoonk/print/board-text";
import { ClassFigureView } from "@zoonk/print/class-figure";
import { toChoiceLetter } from "@zoonk/print/questions";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type Question = PlanContent["check"][number];
type CheckOption = Pick<Question["options"][number], "text"> & Partial<Question["options"][number]>;

function Option({ letter, option }: { letter: string; option: CheckOption }) {
  const t = useExtracted();
  const { isCorrect, shows, text } = option;

  return (
    <li className="flex gap-3 text-sm leading-6">
      <b className="w-4 shrink-0 font-medium">{letter}</b>
      <span className="flex min-w-0 flex-col">
        <span className={cn("flex items-center gap-1.5", isCorrect && "font-medium")}>
          {text}
          {isCorrect && (
            <CheckIcon
              aria-label={t("Right")}
              className="text-success size-4 shrink-0"
              role="img"
            />
          )}
        </span>
        {shows && <span className="text-muted-foreground text-xs leading-5">{shows}</span>}
      </span>
    </li>
  );
}

/**
 * The quick check as its teacher reads it: every question, its right answer, and what each wrong one shows.
 * A public page has only the questions and their choices.
 */
export function CheckQuestions({
  check,
  icons,
}: Pick<PlanContent, "icons"> & {
  check: (Pick<Question, "board" | "figure" | "question"> & { options: CheckOption[] })[];
}) {
  return (
    <ol className="flex max-w-[62ch] flex-col gap-10">
      {check.map(({ board, figure, options, question }, index) => (
        <li className="flex flex-col gap-3" key={question}>
          <p className="flex gap-3 text-base leading-7 font-medium">
            <span className="text-muted-foreground w-4 shrink-0 font-mono text-xs leading-7">
              {index + 1}
            </span>
            {question}
          </p>
          <div className="flex flex-col gap-3 ps-7">
            {board && (
              <div className="bg-muted/60 rounded-lg p-3 text-sm">
                <BoardText text={board} />
              </div>
            )}
            {figure && (
              <ClassFigureView
                className="w-fit"
                figure={figure}
                icons={icons}
                id={`check-${index}`}
                label={question}
              />
            )}
            <ul className="flex flex-col gap-1.5">
              {options.map((option, at) => (
                <Option key={option.text} letter={toChoiceLetter(at)} option={option} />
              ))}
            </ul>
          </div>
        </li>
      ))}
    </ol>
  );
}
