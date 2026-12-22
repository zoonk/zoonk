"use client";

import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted, useFormatter } from "next-intl";
import { CHOICE_CARD_PICKED_CLASS } from "../onboarding/choice-styles";

const PERCENT = 100;

export type MockTile = {
  /** Which day's test it is, on an exam sat over several. */
  day?: string;
  label: string;
  /** How the learner last did on it; absent before they sat it. */
  lastPercent?: number;
  /** Why it can't be started now. */
  marks?: React.ReactNode;
  /** False for a mock of written parts alone, whose grade is no share of right answers. */
  scored: boolean;
  value: string;
};

const TILE_CLASS = cn(
  "bg-muted/60 hover:bg-muted press has-focus-visible:ring-ring/50 has-data-checked:inset-ring-foreground picked:forced-fill relative flex min-h-20 cursor-pointer flex-col items-stretch justify-between gap-3 rounded-xl p-3 leading-normal font-normal [--press-scale:0.99] has-focus-visible:ring-[3px] has-data-checked:inset-ring-2",
  CHOICE_CARD_PICKED_CLASS,
);

function LastPercent({ percent }: { percent: number }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <span className="text-muted-foreground text-2xs shrink-0 font-mono tabular-nums">
      <span className="sr-only">{t("Last result")} </span>
      {format.number(percent / PERCENT, { style: "percent" })}
    </span>
  );
}

/**
 * One pick among a few mocks, each a tile with how the learner last did on it. `spanLast` gives a
 * lone last tile its whole row where the tiles sit two abreast, as the one mock that is all the others.
 */
export function MockTiles({
  label,
  onChange,
  spanLast = false,
  tiles,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  spanLast?: boolean;
  tiles: readonly MockTile[];
  value: string | null;
}) {
  return (
    <div className="@container">
      <RadioGroup
        aria-label={label}
        className="grid-cols-2 gap-2 @2xl:grid-cols-3 @4xl:grid-cols-4"
        onValueChange={(next) => {
          const tile = tiles.find((entry) => entry.value === next);

          if (tile) {
            onChange(tile.value);
          }
        }}
        value={value}
      >
        {tiles.map((tile) => (
          <RadioGroupOption
            className={cn(TILE_CLASS, spanLast && "@max-2xl:last:odd:col-span-full")}
            data-slot="mock-tile"
            key={tile.value}
          >
            <RadioGroupItem
              className="absolute inset-0 aspect-auto size-auto opacity-0"
              onKeyDown={(event) => {
                // Enter picks the tile in focus before it starts anything: the screen's Enter would start the one picked earlier.
                if (event.key === "Enter" && tile.value !== value) {
                  event.preventDefault();
                  event.stopPropagation();
                  onChange(tile.value);
                }
              }}
              value={tile.value}
            />

            <span className="flex flex-col gap-0.5">
              <span className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 text-sm font-medium text-balance wrap-break-word">
                  {tile.label}
                </span>
                {tile.lastPercent !== undefined && <LastPercent percent={tile.lastPercent} />}
              </span>
              {tile.day && <span className="text-muted-foreground text-xs">{tile.day}</span>}
              {tile.marks}
            </span>

            {tile.scored && (
              <Meter as="span" className="forced-colors:bg-surface-3!">
                {tile.lastPercent !== undefined && (
                  <MeterFill
                    as="span"
                    className="bg-success forced-colors:bg-success!"
                    share={tile.lastPercent / PERCENT}
                  />
                )}
              </Meter>
            )}
          </RadioGroupOption>
        ))}
      </RadioGroup>
    </div>
  );
}
