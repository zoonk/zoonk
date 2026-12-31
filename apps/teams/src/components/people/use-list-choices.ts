import { type getPeopleList } from "@zoonk/core/teams/joining/import-people";
import { useState } from "react";

type List = Extract<Awaited<ReturnType<typeof getPeopleList>>, { status: "ready" }>["data"];

/** What somebody said of a list of people before adding it, and who that leaves. */
export function useListChoices({ added, changed, id: listId, missing, ...list }: List) {
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());

  const coming = added.filter(({ row }) => !out.has(String(row)));
  const changing = changed.filter(({ id }) => !out.has(id));
  const teamsOut = new Set(list.newTeams.flatMap(({ id, name }) => (out.has(id) ? [name] : [])));

  const joinTeam = (name: string) =>
    list.teamDoubts.find(({ id, team }) => team === name && answers[id])?.sameAs ?? name;

  const newTeams = list.newTeams
    .filter(({ name }) => joinTeam(name) === name)
    .map(({ id, lines, name }) => ({
      id,
      name,
      people: lines.filter((line) => !out.has(line)).length,
    }));

  const gone = new Set(added.flatMap(({ name, row }) => (out.has(String(row)) ? [name] : [])));

  const leads = list.leads
    .filter(({ lines, name }) => !gone.has(name) && lines.some((line) => !out.has(line)))
    .map(({ name, team }) => ({ name, team: joinTeam(team) }))
    .filter(({ team }) => !teamsOut.has(team));

  return {
    answer: (id: string, isSame: boolean) => setAnswers({ ...answers, [id]: isSame }),
    changing,
    coming,
    input: { answers, left: [...left], listId, out: [...out] },
    isNobody: coming.length + changing.length + left.size + leads.length === 0,
    leads,
    left,
    missing,
    newTeams: newTeams.filter(({ people }) => people > 0),
    out,
    sayLeft: (id: string, isGone: boolean) => {
      const others = [...left].filter((other) => other !== id);
      setLeft(new Set(isGone ? [...others, id] : others));
    },
    takeOut: (keys: readonly string[], isOut: boolean) => {
      const others = [...out].filter((key) => !keys.includes(key));
      setOut(new Set(isOut ? [...others, ...keys] : others));
    },
    toTeams: (names: readonly string[]) =>
      [...new Set(names.map((name) => joinTeam(name)))].filter((team) => !teamsOut.has(team)),
  };
}
