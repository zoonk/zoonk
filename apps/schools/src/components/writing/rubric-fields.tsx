"use client";

import {
  MAX_CRITERION,
  MAX_DESCRIPTION,
  MOST_POINTS,
  type RubricPoint,
} from "@zoonk/core/schools/writing/rubric-point";
import { type Rubrics } from "@zoonk/core/schools/writing/see-rubrics";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { Textarea } from "@zoonk/ui/components/textarea";
import { Toggle } from "@zoonk/ui/components/toggle";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type TextKind, useTextKindNames } from "./use-kind-names";

const EMPTY: RubricPoint = { code: null, criterion: "", description: "", key: null, steps: null };

function PointFields({
  number,
  onChange,
  onRemove,
  point: { code, criterion, description },
}: {
  number: number;
  onChange: (change: Partial<RubricPoint>) => void;
  onRemove: () => void;
  point: RubricPoint;
}) {
  const t = useExtracted();

  return (
    <li className="flex items-start gap-2">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center gap-3">
          <Input
            aria-label={t({
              description: "[criterion] One thing a teacher reads a text for, by its number.",
              id: "rubricPoint",
              message: "Point {number, number}",
              values: { number },
            })}
            className="font-medium"
            maxLength={MAX_CRITERION}
            onChange={(event) => onChange({ code: null, criterion: event.target.value })}
            placeholder={t("What you’ll read for")}
            value={criterion}
          />
          {code && <span className="text-muted-foreground shrink-0 font-mono text-xs">{code}</span>}
        </div>
        <Textarea
          aria-label={t({
            description: "What one point of a rubric looks like when it's done well.",
            message: "What point {number, number} looks like",
            values: { number },
          })}
          className="min-h-16 text-sm"
          maxLength={MAX_DESCRIPTION}
          // Our steps count toward our own words.
          onChange={(event) => onChange({ description: event.target.value, steps: null })}
          placeholder={t("What it looks like when it’s there")}
          value={description}
        />
      </div>
      <Button
        aria-label={t("Remove point {number, number}", { number })}
        edge="end"
        onClick={onRemove}
        size="icon"
        variant="ghost"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </li>
  );
}

function PointList({ points }: { points: readonly RubricPoint[] }) {
  return (
    <dl className="bg-muted/50 flex flex-col gap-4 rounded-2xl p-4">
      {points.map(({ code, criterion, description }) => (
        <div className="flex flex-col gap-0.5" key={criterion}>
          <dt className="flex items-baseline justify-between gap-4 text-sm font-medium">
            {criterion}
            {code && (
              <span className="text-muted-foreground font-mono text-xs font-normal">{code}</span>
            )}
          </dt>
          <dd className="text-muted-foreground text-sm leading-5">{description}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What kind of text it is, and under it what it's read for: ours for that kind, the teacher's last, or their words. */
export function RubricFields({
  label,
  onChange,
  rubric,
  rubrics: { own, ready },
  textKind,
}: {
  label: string;
  onChange: (change: { rubric: RubricPoint[]; textKind?: TextKind }) => void;
  rubric: RubricPoint[];
  rubrics: Rubrics;
  textKind: TextKind;
}) {
  const t = useExtracted();
  const names = useTextKindNames();
  const forId = useId();
  // Ours are words to read until the teacher wants others.
  const [isChanging, setIsChanging] = useState(false);

  const choices: { points: readonly RubricPoint[]; value: TextKind }[] = [
    ...ready.map(({ kind, points }) => ({ points, value: kind })),
    { points: own?.points ?? [EMPTY], value: "own" },
    { points: [], value: "any" },
  ];

  const change = (at: number, next: Partial<RubricPoint>) =>
    onChange({ rubric: rubric.map((one, index) => (index === at ? { ...one, ...next } : one)) });

  return (
    <>
      <div aria-label={label} className="flex flex-wrap gap-2" role="group">
        {choices.map(({ points, value }) => (
          <Toggle
            className="h-auto min-h-10 py-1 whitespace-normal"
            key={value}
            onPressedChange={() => {
              // The one that's picked has what the teacher wrote over ours.
              if (value === textKind) {
                return;
              }

              setIsChanging(value === "own");
              onChange({ rubric: [...points], textKind: value });
            }}
            pressed={textKind === value}
            size="lg"
            variant="outline"
          >
            {names[value]}
          </Toggle>
        ))}
      </div>
      {(rubric.length > 0 || isChanging) && (
        <section aria-labelledby={forId} className="flex flex-col gap-3">
          <h3 className="text-sm font-medium" id={forId}>
            {t({ description: "What a teacher looks at in a text.", message: "Read it for" })}
          </h3>
          {isChanging ? (
            <ul className="flex flex-col gap-5">
              {rubric.map((point, index) => (
                <PointFields
                  // oxlint-disable-next-line react/no-array-index-key -- A point has no name of its own while it's typed.
                  key={index}
                  number={index + 1}
                  onChange={(next) => change(index, next)}
                  onRemove={() => onChange({ rubric: rubric.filter((_, at) => at !== index) })}
                  point={point}
                />
              ))}
            </ul>
          ) : (
            <PointList points={rubric} />
          )}
          {!isChanging && (
            <Button className="self-start" onClick={() => setIsChanging(true)} variant="outline">
              {t({
                description: "[button] Lets a teacher rewrite the points a text is read for.",
                message: "Change these",
              })}
            </Button>
          )}
          {isChanging && rubric.length < MOST_POINTS && (
            <Button
              className="self-start"
              icon={<PlusIcon aria-hidden="true" />}
              onClick={() => onChange({ rubric: [...rubric, EMPTY] })}
              variant="outline"
            >
              {t("Add something to look for")}
            </Button>
          )}
        </section>
      )}
    </>
  );
}
