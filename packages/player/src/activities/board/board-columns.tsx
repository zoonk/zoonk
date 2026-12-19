import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ProgressIndicator, ProgressRoot, ProgressTrack } from "@zoonk/ui/components/progress";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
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

function BoardColumn({ group, height }: { group: Group; height?: string }) {
  const format = useFormatter();
  const { label, items, place } = group;

  const cardsHeight: CSSPropertiesWithVariables | undefined = height
    ? { "--cards-height": height }
    : undefined;

  const heading = (
    <>
      {label}
      <span className="text-foreground font-mono">{format.number(items.length)}</span>
    </>
  );

  const style = "flex w-full items-center justify-between gap-1 text-sm wrap-anywhere";

  return (
    <div className="row-span-2 grid grid-rows-subgrid @max-[19em]:flex @max-[19em]:flex-col @max-[19em]:gap-2">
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
      <dd className="min-h-(--cards-height) @max-[19em]:min-h-0" style={cardsHeight}>
        <Cards cards={items} />
      </dd>
    </div>
  );
}

/** A column narrower than about 6em of its cards' text breaks their words, so the columns stack below that. */
export function Columns({ groups, height }: { groups: Group[]; height?: string }) {
  return (
    <div className="@container text-sm">
      <dl className="grid grid-cols-3 grid-rows-[auto_1fr] gap-2 @max-[19em]:flex @max-[19em]:flex-col @max-[19em]:gap-4">
        {groups.map((group) => (
          <BoardColumn group={group} height={height} key={group.label} />
        ))}
      </dl>
    </div>
  );
}
