import { PersonFace } from "@zoonk/learn/_components/person-face";
import { cn } from "@zoonk/ui/lib/utils";
import { TriangleAlertIcon } from "lucide-react";

export type TileTone = "outline" | "plain" | "solid";

const TONE_CLASS: Record<TileTone, string> = {
  outline: "bg-background ring-foreground ring-2 ring-inset",
  plain: "bg-muted/60 hover:bg-muted",
  solid: "bg-foreground text-background picked:forced-fill",
};

export function getTileClass(tone: TileTone): string {
  return cn(
    "focus-visible:ring-ring/50 press relative flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-2 text-center outline-none select-none focus-visible:ring-[3px] lg:gap-2 lg:py-4",
    "[@media(max-height:44rem)]:max-lg:gap-0.5 [@media(max-height:44rem)]:max-lg:py-1.5",
    TONE_CLASS[tone],
  );
}

/** Four across on a phone, so a class of 26 is a screen and a half. */
export const TILES_CLASS =
  "grid grid-cols-4 gap-1.5 sm:grid-cols-5 sm:gap-2 lg:grid-cols-7 lg:gap-3";

/** A student in a tile: their face, their name and what everybody with them must know, read with no press. */
export function TileFace({
  alerts,
  lines,
  mark,
  name,
  number = null,
  personId,
  spoken,
  tone,
}: {
  alerts: readonly string[];
  /** Quiet under the name, for a grown-up: their child, or what they do and where. */
  lines?: readonly string[];
  mark?: React.ReactNode;
  name: { full: string; short: string };
  /** Theirs in the class, where the school calls it by its numbers. */
  number?: number | null;
  personId: string;
  /** What a screen reader says of them, since it hears nothing the tile draws. */
  spoken: readonly (string | number | false | null | undefined)[];
  tone: TileTone;
}) {
  const words = lines?.filter(Boolean).join("\n");

  return (
    <>
      <span className="sr-only">{spoken.filter(Boolean).join(", ")}</span>
      <span aria-hidden="true" className="text-foreground">
        <PersonFace
          className="[--tile-face:2.5rem] lg:[--tile-face:3rem] [@media(max-height:44rem)]:max-lg:[--tile-face:1.75rem]"
          person={{ id: personId, name: name.full }}
          size="var(--tile-face)"
        />
      </span>
      <span
        aria-hidden="true"
        className="line-clamp-2 w-full text-xs leading-4 font-medium wrap-anywhere"
      >
        {name.short}
      </span>
      {words && (
        <span
          aria-hidden="true"
          className="text-muted-foreground text-2xs narrow-words line-clamp-3 w-full leading-3.5 whitespace-pre-line"
        >
          {words}
        </span>
      )}
      {alerts.map((alert) => (
        <span
          aria-hidden="true"
          className={cn(
            "text-2xs narrow-words max-w-full leading-3.5 font-medium text-balance",
            // A filled tile is as light or dark as the other mode's page.
            tone === "solid" ? "text-warning dark:text-amber-800" : "text-warning-text",
          )}
          key={alert}
        >
          <TriangleAlertIcon className="me-0.5 inline-block size-3 align-[-0.125em]" />
          {alert}
        </span>
      ))}
      {number !== null && (
        <span
          aria-hidden="true"
          className={cn(
            "text-2xs absolute inset-s-2 top-1.5 font-mono tabular-nums",
            tone !== "solid" && "text-muted-foreground",
          )}
        >
          {number}
        </span>
      )}
      {mark && (
        <span className="absolute inset-e-1.5 top-1.5 [&_svg]:size-3.5 lg:[&_svg]:size-4">
          {mark}
        </span>
      )}
    </>
  );
}
