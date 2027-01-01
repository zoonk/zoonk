import { useState } from "react";
import { type PeopleList } from "./list-questions";

/** What somebody said of a list of people before adding it, and who that leaves. */
export function useListChoices({ added, changed, id: listId, missing, ...list }: PeopleList) {
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());

  // Once somebody said who a line is, it isn't anybody new.
  const same = list.namesakes.filter(({ id }) => answers[id]);
  const sameRows = new Set(same.map(({ row }) => row));
  const coming = added.filter(({ row }) => !out.has(String(row)) && !sameRows.has(row));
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
    isNobody: coming.length + changing.length + left.size + leads.length + same.length === 0,
    leads,
    left,
    missing,
    /** Whose line it is, where that can be one of two people. */
    namesake: list.namesakes.find(({ id, row }) => answers[id] === undefined && !sameRows.has(row)),
    newTeams: newTeams.filter(({ people }) => people > 0),
    out,
    /** Whoever somebody here said is there already. Saying so can put their email right. */
    same,
    sayLeft: (ids: readonly string[]) => setLeft(new Set(ids)),
    takeOut: (keys: readonly string[], isOut: boolean) => {
      const others = [...out].filter((key) => !keys.includes(key));
      setOut(new Set(isOut ? [...others, ...keys] : others));
    },
    /** Whoever on it is at the company already, whether the list or somebody here said so. */
    there: [...list.there, ...same.map(({ person }) => person)].filter(({ id }) => !out.has(id)),
    toTeams: (names: readonly string[]) =>
      [...new Set(names.map((name) => joinTeam(name)))].filter((team) => !teamsOut.has(team)),
  };
}
