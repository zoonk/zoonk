"use client";

import { PeopleChecks } from "@/components/people/people-checks";
import { type readPastTraining } from "@zoonk/core/teams/proof/past-training";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { type z } from "zod";
import { ITS_OWN_NAME, LEFT_OUT } from "./use-past-choices";

type List = z.output<typeof readPastTraining.output>;
type Kind = List["kinds"][number];
type Taker = Kind["takers"][number];

function useDay(): (isoDate: string) => string {
  const locale = useAppLocale();
  return (isoDate) => formatIsoDate({ isoDate, locale, today: isoDate, year: "always" });
}

/** Whoever the list says took it, ticked, each with the day we read. Once it's added, only who that was. */
export function Takers({
  day,
  isAdded,
  onChange,
  out,
  takers,
}: {
  day: string;
  isAdded: boolean;
  onChange: (line: number, isOut: boolean) => void;
  out: ReadonlySet<number>;
  takers: Kind["takers"];
}) {
  const t = useExtracted();
  const toDay = useDay();
  const count = takers.filter(({ line }) => !out.has(line)).length;

  const label = t("{count, plural, one {# person} other {# people}}", { count });

  const toFacts = ({ doneOn, validUntil }: Taker) => {
    const takenOn = doneOn ?? day;

    return [
      takenOn
        ? toDay(takenOn)
        : t({
            description: "Beside somebody a list says took a training, without the day.",
            message: "No date",
          }),
      validUntil &&
        t({
          description: "Beside training people took before: the last day any of it is good.",
          message: "good until {day}",
          values: { day: toDay(validUntil) },
        }),
    ];
  };

  const people = takers.map((taker) => ({
    description: toFacts(taker).filter(Boolean).join(", "),
    id: String(taker.line),
    name: taker.name,
  }));

  return (
    <QuietDisclosure label={label}>
      {isAdded ? (
        <ListGroup>
          {people.map(({ description, id, name }) => (
            <ListRow key={id}>
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
                <ListRowDescription>{description}</ListRowDescription>
              </ListRowContent>
            </ListRow>
          ))}
        </ListGroup>
      ) : (
        <div className="pt-2">
          <PeopleChecks
            label={label}
            onChange={(ticked) => {
              const changed = takers.find(
                ({ line }) => ticked.includes(String(line)) === out.has(line),
              );

              if (changed) {
                onChange(changed.line, !out.has(changed.line));
              }
            }}
            people={people}
            value={takers.flatMap(({ line }) => (out.has(line) ? [] : [String(line)]))}
          />
        </div>
      )}
    </QuietDisclosure>
  );
}

/** For whoever the list only ticks. */
export function DayField({
  count,
  onChange,
  today,
  value,
}: {
  count: number;
  onChange: (day: string) => void;
  today: string;
  value: string;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>
        {t({
          description:
            "Over a field for a day. The list somebody sent says these people took a training, with a tick in place of the day. Without one, they aren't added.",
          message:
            "{count, plural, one {# person has no date. Pick one, or they’re left out} other {# people have no date. Pick one, or they’re left out}}",
          values: { count },
        })}
      </FieldLabel>
      <Input
        className="sm:w-72"
        id={id}
        max={today}
        onChange={(event) => onChange(event.target.value)}
        type="date"
        value={value}
      />
    </Field>
  );
}

export function KindRow({
  children,
  isAdded,
  kind,
  onPick,
  place,
  trainings,
}: {
  children: React.ReactNode;
  isAdded: boolean;
  kind: Kind;
  onPick: (place: string) => void;
  place: string;
  trainings: List["trainings"];
}) {
  const t = useExtracted();

  const name =
    kind.title ??
    t({
      description: "Stands for a training on a list with no name.",
      message: "Training with no name",
    });

  return (
    <ListRow className="flex-wrap items-center gap-y-2 py-3">
      <ListRowContent className="basis-56">
        <ListRowTitle>{name}</ListRowTitle>
      </ListRowContent>
      <NativeSelect
        aria-label={t({
          description: "Names a choice: which course a training on a list counts for.",
          message: "{name} counts for",
          values: { name },
        })}
        className="w-full sm:w-72"
        disabled={isAdded}
        onChange={(event) => onPick(event.target.value)}
        value={place}
      >
        {trainings.map((training) => (
          <NativeSelectOption key={training.id} value={training.id}>
            {training.title}
          </NativeSelectOption>
        ))}
        <NativeSelectOption value={ITS_OWN_NAME}>
          {t({
            description:
              "A choice for a training on a list that no course of the company answers: it's kept as a record by its own name.",
            message: "Keep it by its own name",
          })}
        </NativeSelectOption>
        <NativeSelectOption value={LEFT_OUT}>
          {t({
            description: "A choice for a training on a list: it isn't added.",
            message: "Leave it out",
          })}
        </NativeSelectOption>
      </NativeSelect>
      <div className="flex basis-full flex-col gap-4">{children}</div>
    </ListRow>
  );
}
