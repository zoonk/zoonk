"use client";

import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

const MOST_WORDS = 500;

/** The teacher's own words, and the way back from the last ones. */
export function ChangeIt({
  busy,
  onChange,
  onUndo,
  said,
  suggested,
}: {
  busy: boolean;
  onChange: (said: string) => void;
  /** Null when there's nothing to go back to. */
  onUndo: (() => void) | null;
  /** What they asked for to get here. */
  said: string | null;
  /** Something this class needs, ready to press. */
  suggested: string | null;
}) {
  const t = useExtracted();
  const [words, setWords] = useState("");
  const asked = words.trim() || suggested || "";

  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();

          if (asked && !busy) {
            onChange(asked);
          }
        }}
      >
        <Input
          aria-label={t("What to change in this class")}
          className="h-11 flex-1"
          disabled={busy}
          maxLength={MOST_WORDS}
          onChange={(event) => setWords(event.target.value)}
          placeholder={suggested ?? t("Shorter, outdoors, no paper…")}
          value={words}
        />
        <Button busy={busy} disabled={!asked} size="lg" type="submit" variant="outline">
          {t({ description: "[button] Changes a class plan as asked.", message: "Change it" })}
        </Button>
      </form>
      {onUndo && (
        <div className="flex min-h-9 items-center gap-3" role="status">
          <span className="text-muted-foreground min-w-0 flex-1 truncate text-sm">
            {said ? <q>{said}</q> : t("Changed")}
          </span>
          <Button disabled={busy} onClick={onUndo} variant="ghost">
            <Undo2Icon aria-hidden="true" data-icon="inline-start" />
            {t("Undo")}
          </Button>
        </div>
      )}
    </div>
  );
}
