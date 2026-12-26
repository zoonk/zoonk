"use client";

import { BEFORE_DAY_ONE, LAST_DAY } from "@zoonk/core/teams/path/path-parts";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { MonthIcon } from "./month-icon";
import { type PathThing, type PathWho, useRowTitle, useWhoName } from "./row-words";

type Named = { id: string; title: string };

export type Choices = { situations: readonly Named[]; trainings: readonly Named[] };

export type Kind = PathThing["kind"];

const KINDS = ["learn", "practice", "meet", "do", "say"] as const satisfies readonly Kind[];
const MAX_WORDS = 300;
const SOMEBODY = "somebody";
const NOBODY = "nobody";

export function PickKind({ onPick }: { onPick: (kind: Kind) => void }) {
  const t = useExtracted();

  const names: Record<Kind, string> = {
    do: t({ description: "Row: gives somebody a task at work.", message: "Something to do" }),
    learn: t("A course"),
    meet: t({
      description: "Row: gives somebody a person to meet at work.",
      message: "Somebody to meet",
    }),
    practice: t({ description: "A practice with no name.", message: "A practice" }),
    say: t({
      description:
        "Row: adds a question about a new person that whoever leads them answers, such as “Ready for calls?”.",
      message: "A question for their lead",
    }),
  };

  return (
    <DrawerContent className="pt-2">
      <ListGroup>
        {KINDS.map((kind) => (
          <ListRowButton key={kind} onClick={() => onPick(kind)}>
            <ListRowIcon>
              <MonthIcon day={1} kind={kind} />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{names[kind]}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        ))}
      </ListGroup>
    </DrawerContent>
  );
}

export function PickThing({
  choices,
  held,
  onChange,
  thing,
}: {
  choices: Choices;
  /** What the row holds already, which nobody new may get while something in it is open. */
  held: Named | null;
  onChange: (thing: PathThing) => void;
  thing: Extract<PathThing, { kind: "learn" | "practice" }>;
}) {
  const t = useExtracted();
  const selectId = useId();
  const titleOf = useRowTitle();
  const known = thing.kind === "learn" ? choices.trainings : choices.situations;
  const options = held && !known.some(({ id }) => id === held.id) ? [held, ...known] : known;
  const value = thing.kind === "learn" ? thing.trainingId : thing.situationId;

  return (
    <Field>
      <FieldLabel htmlFor={selectId}>
        {thing.kind === "learn"
          ? t({
              description: "[lesson-course] A company's course of lessons.",
              id: "lessonCourse",
              message: "Course",
            })
          : t({
              description: "[one-practice] Label over a conversation to practice, to pick.",
              id: "onePractice",
              message: "Practice",
            })}
      </FieldLabel>
      <NativeSelect
        id={selectId}
        onChange={({ target }) => {
          const id = target.value || null;

          onChange(
            thing.kind === "learn" ? { ...thing, trainingId: id } : { ...thing, situationId: id },
          );
        }}
        value={value ?? ""}
      >
        <NativeSelectOption value="">{titleOf({ picked: null, thing })}</NativeSelectOption>
        {options.map(({ id, title }) => (
          <NativeSelectOption key={id} value={id}>
            {title}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}

export function PickWho({
  draft: { thing, whoName },
  onPick,
  onSomebody,
}: {
  draft: { thing: Extract<PathThing, { words: string }>; whoName: string | null };
  onPick: (who: PathWho | null) => void;
  onSomebody: () => void;
}) {
  const t = useExtracted();
  const id = useId();
  const nameOf = useWhoName();
  const { kind, who } = thing;

  const labels = {
    do: t({
      description: "Label over who says something a new person did is done.",
      message: "Who checks it",
    }),
    meet:
      thing.day === BEFORE_DAY_ONE
        ? t({
            description: "Label over who writes to a new person before their first day at work.",
            message: "Who writes to them",
          })
        : t({ description: "A field: somebody to meet at work.", message: "Who to meet" }),
    say: t({
      description: "Label over who answers a question about a new person at work.",
      message: "Who says it",
    }),
  };

  return (
    <Field>
      <FieldLabel htmlFor={id}>{labels[kind]}</FieldLabel>
      <NativeSelect
        id={id}
        onChange={({ target: { value } }) => {
          if (value === SOMEBODY) {
            onSomebody();
          } else {
            onPick(value === "lead" || value === "buddy" ? { kind: value } : null);
          }
        }}
        value={who?.kind ?? NOBODY}
      >
        {kind === "do" && (
          <NativeSelectOption value={NOBODY}>
            {t({
              description:
                "Who says something a new person did is done: they do, and nobody checks it.",
              message: "Nobody, they say it’s done",
            })}
          </NativeSelectOption>
        )}
        <NativeSelectOption value="lead">
          {nameOf({ who: { kind: "lead" }, whoName: null })}
        </NativeSelectOption>
        <NativeSelectOption value="buddy">
          {nameOf({ who: { kind: "buddy" }, whoName: null })}
        </NativeSelectOption>
        {who?.kind === "person" && (
          <NativeSelectOption value="person">{nameOf({ who, whoName })}</NativeSelectOption>
        )}
        <NativeSelectOption value={SOMEBODY}>
          {t({
            description: "In a list of who does something at work: picks a person by name.",
            message: "Pick somebody…",
          })}
        </NativeSelectOption>
      </NativeSelect>
    </Field>
  );
}

export function PickWhen({
  onChange,
  thing,
}: {
  onChange: (when: Partial<Pick<PathThing, "at" | "day">>) => void;
  thing: PathThing;
}) {
  const t = useExtracted();
  const id = useId();

  const label = (day: number) =>
    day === BEFORE_DAY_ONE
      ? t({
          description:
            "Part of a new person's first month at work: what's made ready before they come.",
          message: "Before day one",
        })
      : t({
          description:
            "A day of a new person's first month. Day 1 is their first, and only days they work count.",
          message: "Day {day}",
          values: { day: String(day) },
        });

  return (
    <div className="flex flex-wrap gap-4">
      <Field className="w-fit min-w-44">
        <FieldLabel htmlFor={`${id}-day`}>
          {t({ description: "Label over a day of a first month.", message: "Day" })}
        </FieldLabel>
        <NativeSelect
          id={`${id}-day`}
          onChange={({ target }) => {
            const day = Number(target.value);
            onChange(day === BEFORE_DAY_ONE ? { at: null, day } : { day });
          }}
          value={String(thing.day)}
        >
          {Array.from({ length: LAST_DAY + 1 }, (_, day) => (
            <NativeSelectOption key={day} value={String(day)}>
              {label(day)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      {thing.day > BEFORE_DAY_ONE && (
        <Field className="w-36">
          <FieldLabel htmlFor={`${id}-at`}>
            {t({
              description: "Label over the hour of something in a first month. It can stay empty.",
              message: "Time, if any",
            })}
          </FieldLabel>
          <Input
            className="font-mono"
            id={`${id}-at`}
            onChange={({ target }) => onChange({ at: target.value || null })}
            type="time"
            value={thing.at ?? ""}
          />
        </Field>
      )}
    </div>
  );
}

export function WordsField({
  onChange,
  thing,
}: {
  onChange: (words: string) => void;
  thing: Extract<PathThing, { words: string }>;
}) {
  const t = useExtracted();
  const id = useId();

  const labels = {
    do: t({ description: "A field: something to do at work.", message: "What to do" }),
    meet: t({ description: "A field: what a meeting at work is for.", message: "What for" }),
    say: t({ description: "A field: a question about a new person.", message: "What to ask" }),
  };

  const examples = {
    do: t({ description: "An example in a field.", message: "Listen to three calls" }),
    meet: t({ description: "An example in a field.", message: "Coffee together" }),
    say: t({ description: "An example in a field.", message: "Ready for calls?" }),
  };

  return (
    <Field>
      <FieldLabel htmlFor={id}>{labels[thing.kind]}</FieldLabel>
      <Input
        id={id}
        maxLength={MAX_WORDS}
        onChange={({ target }) => onChange(target.value)}
        placeholder={examples[thing.kind]}
        value={thing.words}
      />
    </Field>
  );
}
