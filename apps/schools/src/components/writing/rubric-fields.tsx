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
import { RadioInput } from "@zoonk/ui/components/radio-input";
import { TAB_CLASS } from "@zoonk/ui/components/tab-class";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { Choices } from "../app/choices";
import { useKindNames } from "./use-kind-names";

type Kind = Rubrics["ready"][number]["kind"] | "none" | "own";

const EMPTY: RubricPoint = { code: null, criterion: "", description: "", steps: null };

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

/** What a text will be read for: ours for its kind, the teacher's last one, or their own words. */
export function RubricFields({
  initialKind,
  onChange,
  points,
  rubrics: { own, ready },
}: {
  /** What it's already read for, when we wrote what to write. */
  initialKind: Rubrics["ready"][number]["kind"] | null;
  onChange: (points: RubricPoint[]) => void;
  points: RubricPoint[];
  rubrics: Rubrics;
}) {
  const t = useExtracted();
  const [kind, setKind] = useState<Kind>(initialKind ?? "none");
  const names = useKindNames();
  // Ours are words to read until the teacher wants others.
  const [isChanging, setIsChanging] = useState(false);

  const group = useId();

  const choices = [
    ...ready.map(({ kind: value, points: rubric }) => ({ label: names[value], rubric, value })),
    {
      label: t({
        description: "[button] A teacher's own points to read a text for.",
        message: "My own",
      }),
      rubric: own?.points ?? [EMPTY],
      value: "own" as const,
    },
    {
      label: t({
        description: "[button] Reads a text with no list of points.",
        message: "Nothing set",
      }),
      rubric: [],
      value: "none" as const,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Choices
        label={t({ description: "What a teacher looks at in a text.", message: "Read it for" })}
      >
        {choices.map(({ value, label, rubric }) => (
          <label
            className={cn(TAB_CLASS, "min-h-control h-auto cursor-pointer py-1 whitespace-normal")}
            key={value}
          >
            <RadioInput
              checked={kind === value}
              className="sr-only"
              name={group}
              onChange={() => {
                setKind(value);
                setIsChanging(value === "own");
                onChange([...rubric]);
              }}
              value={value}
            />
            {label}
          </label>
        ))}
      </Choices>
      {points.length > 0 && !isChanging && (
        <>
          <PointList points={points} />
          <Button className="self-start" onClick={() => setIsChanging(true)} variant="outline">
            {t({
              description: "[button] Lets a teacher rewrite the points a text is read for.",
              message: "Change these",
            })}
          </Button>
        </>
      )}
      {isChanging && (
        <>
          <ul className="flex flex-col gap-5">
            {points.map((point, index) => (
              <PointFields
                // oxlint-disable-next-line react/no-array-index-key -- A point has no name of its own while it's typed.
                key={index}
                number={index + 1}
                onChange={(change) =>
                  onChange(points.map((one, at) => (at === index ? { ...one, ...change } : one)))
                }
                onRemove={() => onChange(points.filter((_, at) => at !== index))}
                point={point}
              />
            ))}
          </ul>
          {points.length < MOST_POINTS && (
            <Button
              className="self-start"
              icon={<PlusIcon aria-hidden="true" />}
              onClick={() => onChange([...points, EMPTY])}
              variant="outline"
            >
              {t({ description: "One more thing to read a text for.", message: "Add a point" })}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
