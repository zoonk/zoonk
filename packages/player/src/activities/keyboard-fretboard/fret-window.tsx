"use client";

import { Button } from "@zoonk/ui/components/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useExtracted } from "next-intl";
import { FRETBOARD_SPAN } from "../_components/guitar-fretboard";

const HIGHEST_WINDOW = 12;

/** For a sound past the first frets, the only one that needs the rest of the neck. */
export function FretWindow({
  firstFret,
  isChecked,
  setFirstFret,
}: {
  firstFret: number;
  isChecked: boolean;
  setFirstFret: (fret: number) => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex items-center justify-between gap-2">
      <Button
        aria-label={t("Lower frets")}
        disabled={isChecked || firstFret <= 1}
        onClick={() => setFirstFret(firstFret - 1)}
        size="icon"
        type="button"
        variant="outline"
      >
        <ChevronLeft aria-hidden="true" />
      </Button>

      <p aria-live="polite" className="text-muted-foreground text-sm tabular-nums">
        {t("Frets {from} to {to}", {
          from: String(firstFret),
          to: String(firstFret + FRETBOARD_SPAN - 1),
        })}
      </p>

      <Button
        aria-label={t("Higher frets")}
        disabled={isChecked || firstFret >= HIGHEST_WINDOW}
        onClick={() => setFirstFret(firstFret + 1)}
        size="icon"
        type="button"
        variant="outline"
      >
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}
