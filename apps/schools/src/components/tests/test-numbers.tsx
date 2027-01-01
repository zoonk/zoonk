"use client";

import { changeTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { type TestChange } from "@zoonk/core/schools/tests/test-change";
import { MOST_TRIES, MOST_VERSIONS } from "@zoonk/core/schools/tests/test-rules";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { Choices } from "../app/choices";
import { useTestReasons } from "./use-test-reasons";

/** A quarter of an hour at a time, up to an hour. */
const QUARTER = 15;
const MINUTES = [QUARTER, 30, 3 * QUARTER, 60];

/** The usual ones, with an official exam's own. */
function listMinutes(own: number | null): number[] {
  return [...new Set([...MINUTES, ...(own ? [own] : [])])].toSorted((a, b) => a - b);
}

type Rules = Pick<TestPage, "minutes" | "tries" | "versions" | "way">;

function upTo(most: number): number[] {
  return Array.from({ length: most }, (_, index) => index + 1);
}

/** A few numbers to pick one of. */
function NumberChoices({
  label,
  numbers,
  onPick,
  picked,
}: {
  label: string;
  numbers: readonly number[];
  onPick: (number: number) => void;
  picked: number | null;
}) {
  return (
    <Choices label={label}>
      {numbers.map((number) => (
        <Toggle
          key={number}
          onPressedChange={() => onPick(number)}
          pressed={picked === number}
          size="lg"
          variant="outline"
        >
          {number}
        </Toggle>
      ))}
    </Choices>
  );
}

/** Versions for neighbors, and a clock and tries on a screen. Paper says its minutes when it has some, as an exam's does. */
export function TestNumbers({
  assignmentId,
  isFirst,
  isForAll,
  rules,
}: {
  assignmentId: string;
  isFirst: boolean;
  /** Somebody alone has no neighbor to need another version from. */
  isForAll: boolean;
  rules: Rules;
}) {
  const t = useExtracted();
  const { change } = useChange(useTestReasons());
  const [shown, show] = useOptimistic(rules, (now, next: Partial<Rules>) => ({ ...now, ...next }));
  const { minutes, tries, versions, way } = shown;

  const pick = (made: TestChange, next: Partial<Rules>) =>
    change(() => changeTestAction({ assignmentId, change: made }), { show: () => show(next) });

  return (
    <>
      {(way === "screens" || (way === "paper" && minutes !== null)) && (
        <Choices label={t("Minutes")}>
          {listMinutes(rules.minutes).map((number) => (
            <Toggle
              key={number}
              onPressedChange={() =>
                pick({ kind: "minutes", minutes: number }, { minutes: number })
              }
              pressed={minutes === number}
              size="lg"
              variant="outline"
            >
              {number}
            </Toggle>
          ))}
          <Toggle
            onPressedChange={() => pick({ kind: "minutes", minutes: null }, { minutes: null })}
            pressed={minutes === null}
            size="lg"
            variant="outline"
          >
            {t("No clock")}
          </Toggle>
        </Choices>
      )}
      {way === "screens" && !isFirst && (
        <NumberChoices
          label={t({ description: "How many times a student may take a test.", message: "Tries" })}
          numbers={upTo(MOST_TRIES)}
          onPick={(number) => pick({ kind: "tries", tries: number }, { tries: number })}
          picked={tries}
        />
      )}
      {isForAll && way !== "cards" && !(isFirst && way === "screens") && (
        <NumberChoices
          label={t({
            description: "How many versions of a test there are, so neighbors get different ones.",
            message: "Versions",
          })}
          numbers={upTo(MOST_VERSIONS)}
          onPick={(number) => pick({ kind: "versions", versions: number }, { versions: number })}
          picked={versions}
        />
      )}
    </>
  );
}
