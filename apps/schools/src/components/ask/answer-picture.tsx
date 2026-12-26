import { type NumbersAnswer } from "@zoonk/core/schools/ask/query-answer";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useFormatValue, usePartName } from "./use-answer-words";

const PERCENT = 100;
const NO_NUMBER = "–";

/** Every part from the same floor, so a bar twice as tall is twice as much. */
export function AnswerPicture({
  answer: { parts, pointKey, query, unit },
}: {
  answer: NumbersAnswer;
}) {
  const t = useExtracted();
  const toName = usePartName();
  const toValue = useFormatValue(unit);
  const most = Math.max(...parts.map(({ value }) => value ?? 0));
  const isWholeScale = unit === "share" && query.kind !== "away";
  // Six in a hundred away is the whole story there, and out of a hundred nobody would see it move.
  const top = isWholeScale ? 1 : most || 1;

  return (
    <ul className="scroll-fade-x -mx-bleed px-bleed flex gap-2 overflow-x-auto pb-1 sm:gap-4">
      {parts.map((part) => (
        <li className="flex max-w-24 min-w-12 flex-1 flex-col gap-2" key={part.key}>
          <span className="flex h-44 flex-col justify-end gap-2 sm:h-56">
            <span className="font-mono text-xs tabular-nums sm:text-sm">
              {part.value === null ? (
                <>
                  <span aria-hidden="true">{NO_NUMBER}</span>
                  <span className="sr-only">{t("Too few students to say")}</span>
                </>
              ) : (
                toValue(part.value)
              )}
            </span>
            {part.value !== null && (
              <span
                aria-hidden="true"
                className={cn(
                  "min-h-0.5 shrink rounded-md forced-color-adjust-none",
                  part.key === pointKey ? "bg-success" : "bg-muted",
                )}
                style={{ height: `${(part.value / top) * PERCENT}%` }}
              />
            )}
          </span>
          <span className="text-muted-foreground text-xs wrap-anywhere sm:text-sm">
            {toName(part, query.by)}
          </span>
        </li>
      ))}
    </ul>
  );
}
