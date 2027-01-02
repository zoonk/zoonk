import { toNameWords } from "@zoonk/utils/name-words";
import {
  type Comparable,
  type Person,
  type Verdict,
  clash,
  compare,
  hasDigits,
  toNumberKey,
  toPerson,
} from "./compare-people";
import { type SamePersonDoubt } from "./list-contract";

/** More than this many share it, and it says nothing: a day typed for everyone, or the school's own phone. */
const MOST_ALIKE = 120;

type Pair = [Person, Person];

/** Null leaves two people to what every list says of them. */
export type Judge = (first: Person, second: Person) => Verdict | null;

const judgeNobody: Judge = () => null;

/** Only people with something in common are compared, so 2,000 names don't make two million pairs. */
function listPairs(people: Person[]): Pair[] {
  const groups = new Map<string, Person[]>();

  for (const entry of people) {
    const { birthDate, classKeys, contacts, numbers } = entry.person;

    const keys = [
      `name ${entry.fullName}`,
      birthDate && `born ${birthDate}`,
      ...classKeys.flatMap((key) => [`class ${key}`, `called ${key} ${entry.words[0]}`]),
      ...contacts.map(({ address }) => `contact ${address}`),
      ...numbers.map(({ label, value }) => `number ${label} ${toNumberKey(value)}`),
    ];

    for (const key of keys.filter(Boolean)) {
      const group = groups.get(String(key)) ?? [];
      group.push(entry);
      groups.set(String(key), group);
    }
  }

  const pairs = new Map<string, Pair>();

  for (const group of [...groups.values()].filter(({ length }) => length <= MOST_ALIKE)) {
    for (const [index, first] of group.entries()) {
      for (const second of group.slice(index + 1)) {
        pairs.set(toDoubtId([first.person.id, second.person.id]), [first, second]);
      }
    }
  }

  return [...pairs.values()];
}

function toDoubtId(ids: string[]): string {
  return ids.toSorted().join("|");
}

export type Groups = {
  topOf: (id: string) => string;
  join: (first: string, second: string) => void;
};

const keepNobody = () => false;

/** Who turned out to be whom. Whoever has to be kept names the group, or else the first one named. */
export function makeGroups(isKept: (id: string) => boolean = keepNobody): Groups {
  const parents = new Map<string, string>();

  const topOf = (id: string): string => {
    const parent = parents.get(id);
    return parent === undefined ? id : topOf(parent);
  };

  return {
    join: (first, second) => {
      const [top, other] = [topOf(first), topOf(second)];

      if (top !== other) {
        const [name, joined] = isKept(other) && !isKept(top) ? [other, top] : [top, other];
        parents.set(joined, name);
      }
    },
    topOf,
  };
}

function hasClash(people: readonly Person[]): boolean {
  return people.some((first, index) =>
    people.slice(index + 1).some((second) => clash(first, second)),
  );
}

/** One line that looks like two different children is nobody's until someone says whose. */
function joinSure(people: Person[], same: Pair[]): { groups: Groups; unsure: Pair[] } {
  const trial = makeGroups();
  same.forEach(([first, second]) => trial.join(first.person.id, second.person.id));

  const mixed = new Set(
    [...Map.groupBy(people, ({ person }) => trial.topOf(person.id))]
      .filter(([, group]) => hasClash(group))
      .map(([top]) => top),
  );

  const here = new Set(people.filter(({ isHere }) => isHere).map(({ person }) => person.id));
  const groups = makeGroups((id) => here.has(id));
  const isMixed = ([{ person }]: Pair) => mixed.has(trial.topOf(person.id));

  for (const [first, second] of same.filter((pair) => !isMixed(pair))) {
    groups.join(first.person.id, second.person.id);
  }

  return { groups, unsure: same.filter((pair) => isMixed(pair)) };
}

function listDoubts({ asked, groups }: { asked: Pair[]; groups: Groups }): SamePersonDoubt[] {
  const open = new Map(
    asked
      .map(([first, second]) => ({
        name: first.fullName === second.fullName ? first.fullName : null,
        people: [groups.topOf(first.person.id), groups.topOf(second.person.id)],
      }))
      .filter(({ people: [one, other] }) => one !== other)
      .map((pair) => [toDoubtId(pair.people), pair]),
  );

  // A teacher written once for each class is one question, however many lines it takes.
  const lists = [...Map.groupBy(open.values(), ({ name }) => name)].flatMap(([name, pairs]) => {
    const everyone = [...new Set(pairs.flatMap(({ people }) => people))];
    const isOne = name !== null && pairs.length === (everyone.length * (everyone.length - 1)) / 2;
    return isOne ? [everyone] : pairs.map(({ people }) => people);
  });

  return lists.map((people) => ({ id: toDoubtId(people), people }));
}

/** A practice space keeps a first name and nothing else, so nothing else can say who they are. */
function isBare({ isHere, person }: Person): boolean {
  return (
    isHere &&
    !person.familyName &&
    !person.birthDate &&
    !person.hasFamily &&
    person.contacts.length === 0 &&
    person.numbers.length === 0
  );
}

/** "Student 7" is called that, and "Ana 2" is one more Ana. */
function toCalled(person: Person): string[] {
  const { words } = person;
  const [first = ""] = words;
  return hasDigits(person) ? [first, words.join(" ")] : [first];
}

/**
 * The whole list, brought once the school is confirmed, completes the "Ana" a practice space has in 6A.
 * That takes no question only when the school and the list each have one child in 6A who's called that.
 */
function findPractice({
  groups,
  people,
}: {
  groups: Groups;
  people: Person[];
}): [here: string, listed: string][] {
  const byName = Map.groupBy(
    people.flatMap((entry) =>
      entry.person.classKeys.flatMap((key) =>
        toCalled(entry).map((called) => ({ called: `${key} ${called}`, entry })),
      ),
    ),
    ({ called }) => called,
  );

  return [...byName.values()].flatMap((same): [string, string][] => {
    const entries = same.map(({ entry }) => entry);
    const [here, ...othersHere] = entries.filter(({ isHere }) => isHere);
    const listed = entries.filter(({ isHere }) => !isHere);
    const [first] = listed;

    if (!here || !first || othersHere.length > 0 || !isBare(here)) {
      return [];
    }

    const isAlone = new Set(listed.map(({ person }) => groups.topOf(person.id))).size === 1;
    const name = here.words.join(" ");
    const names = [first.person.givenName, first.fullName].map((one) => toNameWords(one).join(" "));
    return isAlone && names.includes(name) ? [[here.person.id, first.person.id]] : [];
  });
}

export function findSamePeople({
  answers,
  here,
  judge = judgeNobody,
  listed,
}: {
  /** By a doubt's id: whether they're one person. */
  answers: Record<string, boolean>;
  /** Those the school has already, whose ids a group keeps. */
  here: Comparable[];
  judge?: Judge;
  listed: Comparable[];
}): { doubts: SamePersonDoubt[]; groups: Groups } {
  const people = [
    ...here.map((person) => toPerson(person, true)),
    ...listed.map((person) => toPerson(person, false)),
  ];

  const byId = new Map(people.map((entry) => [entry.person.id, entry]));

  const compared = listPairs(people).map((pair) => ({
    pair,
    verdict: judge(...pair) ?? compare(...pair),
  }));

  const pairsOf = (wanted: Verdict) =>
    compared.filter(({ verdict }) => verdict === wanted).map(({ pair }) => pair);

  const { groups, unsure } = joinSure(people, pairsOf("same"));
  const doubts = listDoubts({ asked: [...pairsOf("ask"), ...unsure], groups });
  const members = Map.groupBy(people, ({ person }) => groups.topOf(person.id));
  const membersOf = (id: string) => members.get(groups.topOf(id)) ?? [];

  const mayJoin = (first: string, second: string) =>
    !membersOf(first).some((one) => membersOf(second).some((other) => clash(one, other)));

  const join = (first: string, second: string) => {
    const [one, other] = [groups.topOf(first), groups.topOf(second)];

    if (one !== other) {
      const both = [...membersOf(one), ...membersOf(other)];
      groups.join(one, other);
      members.set(groups.topOf(one), both);
    }
  };

  /** Two dates for one number were in the question itself, so whoever answered it saw both. */
  const wasShown = (ids: string[]) =>
    hasClash(ids.flatMap((id) => byId.get(id) ?? [])) &&
    ids.filter((id) => byId.get(id)?.isHere).length < 2;

  for (const { people: same } of doubts.filter(({ id }) => answers[id])) {
    const [first = "", ...others] = same;

    for (const other of others) {
      if (mayJoin(first, other) || wasShown(same)) {
        join(first, other);
      }
    }
  }

  const refused = doubts.filter(({ id }) => answers[id] === false).map(({ people: two }) => two);

  const wasRefused = (known: string, found: string) =>
    refused.some(
      (two) =>
        two.includes(known) &&
        membersOf(found).some(({ person }) => person.id !== known && two.includes(person.id)),
    );

  for (const [known, found] of findPractice({ groups, people })) {
    if (!wasRefused(known, found) && mayJoin(known, found)) {
      join(known, found);
    }
  }

  // What an answer settled isn't asked again: they're together now, or one of them is with someone else.
  const isOpen = ({ id, people: [first = "", ...others] }: SamePersonDoubt) =>
    !(id in answers) &&
    others.some(
      (other) =>
        groups.topOf(first) !== groups.topOf(other) &&
        (mayJoin(first, other) || wasShown([first, other])),
    );

  const open = doubts
    .filter((doubt) => isOpen(doubt))
    .map(({ id, people: same }) => ({
      id,
      people: [...new Set(same.map((one) => groups.topOf(one)))],
    }));

  return { doubts: open, groups };
}
