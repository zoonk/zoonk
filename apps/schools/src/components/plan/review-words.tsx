"use client";

import { type SeenPlan } from "@zoonk/core/schools/teaching/see-plan";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useId } from "react";

const MOST_WORDS = 1000;

/** What whoever reads the plans and its teacher wrote to each other, beside the plan. */
export function ReviewWords({
  busy,
  onSend,
  onWrite,
  planner,
  reads,
  review: { changedSince, state, words },
  written,
}: {
  busy: boolean;
  /** Writes back without saying yes or no. Null for whoever answers with the bar's own buttons. */
  onSend: (() => void) | null;
  onWrite: (words: string) => void;
  planner: string | null;
  reads: boolean;
  review: NonNullable<SeenPlan["review"]>;
  written: string;
}) {
  const t = useExtracted();
  const id = useId();

  const label =
    reads && planner
      ? t({
          description: "A field to write to a teacher about their plan. {name} is the teacher.",
          message: "Write to {name}",
          values: { name: planner },
        })
      : t("Write back");

  return (
    <section className="flex flex-col gap-4">
      {state === "approved" && (
        <p className="flex items-center gap-2 text-sm font-medium">
          <DoneMark />
          {changedSince
            ? t({
                description: "A plan was approved and its teacher changed it after that.",
                message: "Read, and changed since",
              })
            : t({ description: "Someone read this plan and it's fine.", message: "Looks good" })}
        </p>
      )}
      {words.length > 0 && (
        <ul className="flex flex-col gap-3">
          {words.map(({ at, by, text }) => (
            <li className="flex flex-col gap-0.5 text-sm leading-6" key={at}>
              <span className="text-muted-foreground text-xs">{by}</span>
              <span className="whitespace-pre-line">{text}</span>
            </li>
          ))}
        </ul>
      )}
      {(reads || words.length > 0) && (
        <div className="flex flex-col items-end gap-2">
          <label className="sr-only" htmlFor={id}>
            {label}
          </label>
          <Textarea
            disabled={busy}
            id={id}
            maxLength={MOST_WORDS}
            onChange={(event) => onWrite(event.target.value)}
            placeholder={label}
            rows={2}
            value={written}
          />
          {onSend && written.trim() && (
            <Button busy={busy} onClick={onSend} variant="outline">
              {t("Send")}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
