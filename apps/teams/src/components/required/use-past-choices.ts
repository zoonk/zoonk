import { type Ticked, toTicked } from "@/components/give/asked-groups";
import { type readPastTraining } from "@zoonk/core/teams/proof/past-training";
import { useState } from "react";
import { type z } from "zod";

type List = z.output<typeof readPastTraining.output>;
type Kind = List["kinds"][number];

/** What a row's choice holds beside a training's id. */
export const ITS_OWN_NAME = "own";
export const LEFT_OUT = "out";

/** What somebody said of a list before adding it. */
export function usePastChoices({ asked, doubts, id, kinds }: List) {
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [days, setDays] = useState<Record<string, string>>({});
  const [out, setOut] = useState<ReadonlySet<number>>(new Set());

  const [places, setPlaces] = useState<Record<string, string>>(() =>
    Object.fromEntries(kinds.map(({ key, suggestedId }) => [key, suggestedId ?? ITS_OWN_NAME])),
  );

  const [ticked, setTicked] = useState<Ticked>({});

  const readKind = (kind: Kind) => {
    const place = places[kind.key] ?? LEFT_OUT;
    const day = days[kind.key] ?? "";

    const takers = kind.takers.filter(({ doubt }) => doubt === null || answers[doubt] !== false);
    const kept = takers.filter(({ line }) => !out.has(line));
    const withoutDay = kept.filter(({ doneOn }) => doneOn === null).length;
    const records = kept.length - (day === "" ? withoutDay : 0);

    return { day, place, records: place === LEFT_OUT ? 0 : records, takers, withoutDay };
  };

  const records = kinds.reduce((sum, kind) => sum + readKind(kind).records, 0);

  const laws = asked.filter(({ placeId }) => Object.values(places).includes(placeId));

  const questions = [
    ...new Map(
      laws.flatMap(({ groups }) => groups.map((group) => [group.id, group] as const)),
    ).values(),
  ];

  const theirs = kinds
    .filter(({ key }) => laws.some(({ placeId }) => placeId === places[key]))
    .flatMap((kind) => readKind(kind).takers)
    .filter(({ line }) => !out.has(line));

  const askedOf = [
    ...new Map(theirs.map(({ name, personId }) => [personId, { id: personId, name }])).values(),
  ];

  return {
    answer: (doubt: string, isSame: boolean) => setAnswers({ ...answers, [doubt]: isSame }),
    answers,
    /** Whoever is on it for a law with a question about them, each once. */
    askedOf,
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
      ticked: toTicked(ticked),
    },
    out,
    pickDay: (key: string, day: string) => setDays({ ...days, [key]: day }),
    pickPlace: (key: string, place: string) => setPlaces({ ...places, [key]: place }),
    questions,
    readKind,
    setTicked,
    takeOut: (line: number, isOut: boolean) =>
      setOut(new Set(isOut ? [...out, line] : [...out].filter((other) => other !== line))),
    ticked,
  };
}
