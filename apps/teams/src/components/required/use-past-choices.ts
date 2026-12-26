import { type readPastTraining } from "@zoonk/core/teams/proof/past-training";
import { useState } from "react";
import { type z } from "zod";

type List = z.output<typeof readPastTraining.output>;
type Kind = List["kinds"][number];

/** What a row's choice holds beside a training's id. */
export const ITS_OWN_NAME = "own";
export const LEFT_OUT = "out";

/** What somebody said of a list before adding it. */
export function usePastChoices({ doubts, id, kinds }: List) {
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [days, setDays] = useState<Record<string, string>>({});
  const [out, setOut] = useState<ReadonlySet<number>>(new Set());

  const [places, setPlaces] = useState<Record<string, string>>(() =>
    Object.fromEntries(kinds.map(({ key, suggestedId }) => [key, suggestedId ?? ITS_OWN_NAME])),
  );

  const readKind = (kind: Kind) => {
    const place = places[kind.key] ?? LEFT_OUT;
    const day = days[kind.key] ?? "";

    const takers = kind.takers.filter(({ doubt }) => doubt === null || answers[doubt] !== false);
    const ticked = takers.filter(({ line }) => !out.has(line));
    const withoutDay = ticked.filter(({ doneOn }) => doneOn === null).length;
    const records = ticked.length - (day === "" ? withoutDay : 0);

    return { day, place, records: place === LEFT_OUT ? 0 : records, takers, withoutDay };
  };

  const records = kinds.reduce((sum, kind) => sum + readKind(kind).records, 0);

  return {
    answer: (doubt: string, isSame: boolean) => setAnswers({ ...answers, [doubt]: isSame }),
    answers,
    canAdd: records > 0 && doubts.every(({ id: doubt }) => answers[doubt] !== undefined),
    input: {
      answers,
      days: Object.fromEntries(Object.entries(days).filter(([, day]) => day !== "")),
      listId: id,
      out: [...out],
      places: Object.fromEntries(
        Object.entries(places)
          .filter(([, place]) => place !== LEFT_OUT)
          .map(([key, place]) => [key, place === ITS_OWN_NAME ? null : place]),
      ),
    },
    out,
    pickDay: (key: string, day: string) => setDays({ ...days, [key]: day }),
    pickPlace: (key: string, place: string) => setPlaces({ ...places, [key]: place }),
    readKind,
    takeOut: (line: number, isOut: boolean) =>
      setOut(new Set(isOut ? [...out, line] : [...out].filter((other) => other !== line))),
  };
}
