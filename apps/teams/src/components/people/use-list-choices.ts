import { type getPeopleList } from "@zoonk/core/teams/joining/import-people";
import { useState } from "react";

type List = Extract<Awaited<ReturnType<typeof getPeopleList>>, { status: "ready" }>["data"];

/** What somebody said of a list of people before adding it, and who that leaves. */
export function useListChoices({ added, changed, doubts, id: listId, ...list }: List) {
  const [answers, setAnswers] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(doubts.flatMap(({ id, isLikely }) => (isLikely ? [[id, true]] : []))),
  );

  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());

  const isYes = ({ id }: { id: string }) => answers[id] === true;
  const joinedDoubts = doubts.filter((doubt) => isYes(doubt));
  const joined = new Set(joinedDoubts.map(({ row }) => String(row)));
  const here = new Set(joinedDoubts.map(({ knownId }) => knownId));
  // A line that's the same person as another is that one, in the teams of both.
  const listed = added
    .filter(({ row }) => !joined.has(String(row)))
    .map((person) => ({
      ...person,
      teams: [
        ...person.teams,
        ...joinedDoubts.flatMap(({ into, second }) =>
          into === person.row && second.team ? [second.team] : [],
        ),
      ],
    }));

  const inList = new Map(
    joinedDoubts.flatMap(({ into, row }) =>
      into === null ? [] : [[String(row), String(into)] as const],
    ),
  );

  const coming = listed.filter(({ row }) => !out.has(String(row)));
  const changing = changed.filter(({ id }) => !out.has(id));
  const teamsOut = new Set(list.newTeams.flatMap(({ id, name }) => (out.has(id) ? [name] : [])));

  const joinTeam = (name: string) =>
    list.teamDoubts.find((doubt) => doubt.team === name && isYes(doubt))?.sameAs ?? name;

  const newTeams = list.newTeams
    .filter(({ name }) => joinTeam(name) === name)
    .map(({ id, lines, name }) => ({
      id,
      name,
      people: new Set(
        lines
          .filter((line) => !joined.has(line) || inList.has(line))
          .map((line) => inList.get(line) ?? line)
          .filter((line) => !out.has(line)),
      ).size,
    }));

  const isIn = (line: string) => !out.has(inList.get(line) ?? line);
  const gone = new Set(added.flatMap(({ name, row }) => (out.has(String(row)) ? [name] : [])));

  const leads = list.leads
    .filter(({ lines, name }) => !gone.has(name) && lines.some((line) => isIn(line)))
    .map(({ name, team }) => ({ name, team: joinTeam(team) }))
    .filter(({ team }) => !teamsOut.has(team));

  return {
    answer: (id: string, isSame: boolean) => setAnswers({ ...answers, [id]: isSame }),
    changing,
    coming,
    input: { answers, left: [...left], listId, out: [...out] },
    isNobody:
      coming.length + changing.length + left.size + joinedDoubts.length + leads.length === 0,
    leads,
    left,
    listed,
    missing: list.missing.filter(({ id }) => !here.has(id)),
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
