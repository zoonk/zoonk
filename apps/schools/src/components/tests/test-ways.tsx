"use client";

import { changeTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestChange } from "@zoonk/core/schools/tests/draft-test";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { MOST_TRIES, MOST_VERSIONS, type TestWay } from "@zoonk/core/schools/tests/test-rules";
import { Toggle } from "@zoonk/ui/components/toggle";
import { MonitorIcon, PrinterIcon, SquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useOptimistic } from "react";
import { Choices } from "../app/choices";
import { RadioChoice } from "../app/radio-choice";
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

/**
 * How the class answers, and what goes with it: versions for neighbors, a clock and tries on a screen. Paper
 * says its minutes when it has some, as an official exam's does.
 */
export function TestWays({
  assignmentId,
  hasScreens,
  isFirst,
  isForAll,
  isLocked,
  offersCards,
  rules,
}: {
  assignmentId: string;
  /** Students have lessons on a screen here, so a test may be on one too. */
  hasScreens: boolean;
  isFirst: boolean;
  /** Somebody alone has no neighbor to need another version from. */
  isForAll: boolean;
  /** An office made it for many classes, so only how this one answers is its teacher's. */
  isLocked: boolean;
  offersCards: boolean;
  rules: Rules;
}) {
  const t = useExtracted();
  const id = useId();
  const { change } = useChange(useTestReasons());
  const [shown, show] = useOptimistic(rules, (now, next: Partial<Rules>) => ({ ...now, ...next }));
  const { minutes, tries, versions, way } = shown;

  const pick = (made: TestChange, next: Partial<Rules>) =>
    change(() => changeTestAction({ assignmentId, change: made }), { show: () => show(next) });

  const ways: { icon: React.ReactNode; name: string; way: TestWay }[] = [
    {
      icon: <PrinterIcon aria-hidden="true" data-icon="inline-start" />,
      name: t("On paper"),
      way: "paper",
    },
    ...(hasScreens
      ? [
          {
            icon: <MonitorIcon aria-hidden="true" data-icon="inline-start" />,
            name: t({
              description: "Students answer a test on their screens.",
              message: "On screens",
            }),
            way: "screens" as const,
          },
        ]
      : []),
    ...(offersCards
      ? [
          {
            icon: <SquareIcon aria-hidden="true" data-icon="inline-start" />,
            name: t({ description: "Paper cards a class holds up to answer.", message: "Cards" }),
            way: "cards" as const,
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-7">
      {ways.length > 1 && (
        <div className="flex flex-col gap-2.5">
          <span className="text-sm font-medium" id={id}>
            {t("They answer on")}
          </span>
          <div aria-labelledby={id} className="flex gap-2 lg:flex-col" role="radiogroup">
            {ways.map(({ icon, name, way: one }) => (
              <RadioChoice
                className="lg:h-14 lg:flex-none lg:justify-start lg:px-4"
                icon={icon}
                isOn={one === way}
                key={one}
                onPick={() => pick({ kind: "way", way: one }, { way: one })}
              >
                {name}
              </RadioChoice>
            ))}
          </div>
        </div>
      )}
      {!isLocked && isForAll && way !== "cards" && !(isFirst && way === "screens") && (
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
      {!isLocked && (way === "screens" || (way === "paper" && minutes !== null)) && (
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
      {!isLocked && way === "screens" && !isFirst && (
        <NumberChoices
          label={t({ description: "How many times a student may take a test.", message: "Tries" })}
          numbers={upTo(MOST_TRIES)}
          onPick={(number) => pick({ kind: "tries", tries: number }, { tries: number })}
          picked={tries}
        />
      )}
    </div>
  );
}
