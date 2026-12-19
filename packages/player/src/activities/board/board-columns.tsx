import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ProgressIndicator, ProgressRoot, ProgressTrack } from "@zoonk/ui/components/progress";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, XIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { ACTIVITY_LINE_CLASS, ACTIVITY_PRESS_CLASS } from "../_components/activity-canvas";

export type Card = {
  label: string;
  progress?: number;
  state?: string;
  correct?: boolean;
  pick?: () => void;
  selected?: boolean;
};

function CardFace({ card }: { card: Card }) {
  const locale = useAppLocale();
  const t = useExtracted();
  const { label, progress, state, correct } = card;
  const Icon = correct ? CheckIcon : XIcon;

  const placed = correct !== undefined || (card.pick && !state);

  const style = cn(
    "bg-muted flex min-h-10 w-full flex-col items-start justify-center gap-1 rounded-xl px-2 py-1.5 text-sm wrap-anywhere",
    placed && "min-h-11 border border-transparent",
  );

  const face = (
    <>
      <span className="flex max-w-full items-center gap-1">
        {label}
        {placed && correct === undefined && <span className="size-4 shrink-0" />}
        {correct !== undefined && (
          <>
            <Icon
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0",
                correct ? "text-success-text" : "text-destructive-text",
              )}
            />
            <span className="sr-only">{correct ? t("Correct answer") : t("Incorrect")}</span>
          </>
        )}
      </span>
      {state && <span className="text-muted-foreground">{state}</span>}
      {progress !== undefined && progress > 0 && progress < 1 && (
        <ProgressRoot
          className="w-full"
          locale={locale}
          value={progress}
          max={1}
          aria-label={label}
        >
          <ProgressTrack className="bg-muted-foreground/20 h-1">
            <ProgressIndicator className="bg-foreground/70" />
          </ProgressTrack>
        </ProgressRoot>
      )}
    </>
  );

  return card.pick ? (
    <button
      type="button"
      aria-pressed={card.selected}
      onClick={card.pick}
      className={cn(
        style,
        ACTIVITY_PRESS_CLASS,
        "hover:border-foreground/40 cursor-pointer border border-transparent",
        card.selected && ACTIVITY_LINE_CLASS.active,
      )}
    >
      {face}
    </button>
  ) : (
    <div className={style}>{face}</div>
  );
}

export function Cards({ cards }: { cards: Card[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {cards.map((card) => (
        <li key={card.label}>
          <CardFace card={card} />
        </li>
      ))}
    </ul>
  );
}

type Group = { label: string; items: Card[]; place?: () => void };

export function Columns({ groups, height }: { groups: Group[]; height?: string }) {
  const format = useFormatter();

  return (
    <dl className="grid grid-cols-3 grid-rows-[auto_1fr] gap-2">
      {groups.map(({ label, items, place }) => {
        const heading = (
          <>
            {label}
            <span className="text-foreground font-mono">{format.number(items.length)}</span>
          </>
        );

        const style = "flex w-full items-center justify-between gap-1 text-sm wrap-anywhere";

        return (
          <div className="row-span-2 grid grid-rows-subgrid" key={label}>
            <dt className="text-muted-foreground flex items-end border-b pb-2">
              {place ? (
                <button
                  type="button"
                  onClick={place}
                  className={cn(
                    style,
                    ACTIVITY_PRESS_CLASS,
                    "border-viz-accent bg-viz-accent-soft text-foreground cursor-pointer rounded-xl border border-dashed px-2 font-medium",
                  )}
                >
                  {heading}
                </button>
              ) : (
                <div className={cn(style, !height && "min-h-11 px-2")}>{heading}</div>
              )}
            </dt>
            <dd style={{ minHeight: height }}>
              <Cards cards={items} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
