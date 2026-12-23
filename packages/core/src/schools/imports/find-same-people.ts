import { isSameNameWord, toNameWords } from "@zoonk/utils/name-words";
import { normalizeString } from "@zoonk/utils/string";
import { type SamePersonDoubt } from "./list-contract";

/** What tells two people apart, from a list or from the school's own records. */
export type Comparable = {
  birthDate: string | null;
  classKeys: readonly string[];
  contacts: readonly { address: string }[];
  familyName: string | null;
  givenName: string;
  id: string;
  numbers: readonly { label: string; value: string }[];
};

type Verdict = "apart" | "ask" | "same";

const FEWEST_WORDS = 2;
const SHORTEST_NICKNAME = 3;
/** Two words are shared by many people in one school; three rarely are. */
const RARE_NAME = 3;
/** More than this many share it, and it says nothing: a day typed for everyone, or the school's own phone. */
const MOST_ALIKE = 120;

type Person = { fullName: string; person: Comparable; words: string[] };

function toPerson(person: Comparable): Person {
  const name = [person.givenName, person.familyName].filter(Boolean).join(" ");
  return { fullName: normalizeString(name), person, words: toNameWords(name) };
}

/** "J." for "Jane", "Leo" for "Leonard". */
function isShortFor(first: string, second: string): boolean {
  const [short, long] = first.length <= second.length ? [first, second] : [second, first];
  const isShort = short.length === 1 || short.length >= SHORTEST_NICKNAME;
  return (isShort && long.startsWith(short)) || isSameNameWord(first, second);
}

function haveLikeNames(first: Person, second: Person): boolean {
  const [short, long] =
    first.words.length <= second.words.length
      ? [first.words, second.words]
      : [second.words, first.words];

  if (short.length < FEWEST_WORDS) {
    return false;
  }

  const left = new Set(long);

  const everyWordFits = short.every((word) => {
    const fit = left.has(word) ? word : [...left].find((other) => isShortFor(word, other));
    return fit !== undefined && left.delete(fit);
  });

  return everyWordFits && short.some((word) => word.length > 2 && new Set(long).has(word));
}

function compareNumbers(first: Comparable, second: Comparable): "differ" | "match" | "unknown" {
  const values = new Set(
    first.numbers.flatMap(({ label, value }) => {
      const other = second.numbers.find((number) => number.label === label);
      return other ? [other.value === value] : [];
    }),
  );

  if (values.has(true)) {
    return "match";
  }

  return values.has(false) ? "differ" : "unknown";
}

function shareOne(first: readonly string[], second: readonly string[]): boolean {
  return first.some((value) => second.includes(value));
}

function shareContact(first: Comparable, second: Comparable): boolean {
  return shareOne(
    first.contacts.map(({ address }) => address),
    second.contacts.map(({ address }) => address),
  );
}

function shareClass(first: Comparable, second: Comparable): boolean {
  const isUnknown = first.classKeys.length === 0 || second.classKeys.length === 0;
  return isUnknown || shareOne(first.classKeys, second.classKeys);
}

/** A name alone never makes two rows one person. It takes a number, a birth date or a contact too. */
function compare(first: Person, second: Person): Verdict {
  const [one, other] = [first.person, second.person];
  const numbers = compareNumbers(one, other);
  const isSameName = first.fullName === second.fullName;
  const isLikeName = isSameName || haveLikeNames(first, second);
  const knowsBirths = one.birthDate !== null && other.birthDate !== null;

  if (numbers === "match") {
    return isLikeName ? "same" : "ask";
  }

  if (!isLikeName || numbers === "differ" || (knowsBirths && one.birthDate !== other.birthDate)) {
    return "apart";
  }

  // "Ana" twice in a class is two children more often than one.
  if (Math.min(first.words.length, second.words.length) < FEWEST_WORDS) {
    return "apart";
  }

  const isSure = knowsBirths || shareContact(one, other);

  if (isSure && isSameName) {
    return "same";
  }

  const isRareName = isSameName && first.words.length >= RARE_NAME;
  return isSure || isRareName || shareClass(one, other) ? "ask" : "apart";
}

/** Only people with something in common are compared, so 2,000 names don't make two million pairs. */
function listPairs(people: Person[]): [Person, Person][] {
  const groups = new Map<string, Person[]>();

  for (const entry of people) {
    const { birthDate, classKeys, contacts, numbers } = entry.person;

    const keys = [
      `name ${entry.fullName}`,
      birthDate && `born ${birthDate}`,
      ...classKeys.map((key) => `class ${key}`),
      ...contacts.map(({ address }) => `contact ${address}`),
      ...numbers.map(({ label, value }) => `number ${label} ${value}`),
    ];

    for (const key of keys.filter(Boolean)) {
      const group = groups.get(String(key)) ?? [];
      group.push(entry);
      groups.set(String(key), group);
    }
  }

  const pairs = new Map<string, [Person, Person]>();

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

/** Who turned out to be whom. The first one named stays the name of the group. */
export function makeGroups(): Groups {
  const parents = new Map<string, string>();

  const topOf = (id: string): string => {
    const parent = parents.get(id);
    return parent === undefined ? id : topOf(parent);
  };

  return {
    join: (first, second) => {
      const [top, other] = [topOf(first), topOf(second)];

      if (top !== other) {
        parents.set(other, top);
      }
    },
    topOf,
  };
}

function listDoubts({
  asked,
  groups,
}: {
  asked: [Person, Person][];
  groups: Groups;
}): SamePersonDoubt[] {
  const open = asked
    .map(([first, second]) => ({
      isSameName: first.fullName === second.fullName,
      name: first.fullName,
      people: [groups.topOf(first.person.id), groups.topOf(second.person.id)],
    }))
    .filter(({ people: [one, other] }) => one !== other);

  // A teacher written once for each class is one question, however many lines it takes.
  const sameName = Map.groupBy(
    open.filter(({ isSameName }) => isSameName),
    ({ name }) => name,
  );

  const lists = [
    ...[...sameName.values()].map((same) => same.flatMap(({ people }) => people)),
    ...open.filter(({ isSameName }) => !isSameName).map(({ people }) => people),
  ].map((people) => [...new Set(people)]);

  const doubts = lists.map((people) => ({ id: toDoubtId(people), people }));
  return [...new Map(doubts.map((doubt) => [doubt.id, doubt])).values()];
}

export function findSamePeople({
  answers,
  known = [],
  people,
}: {
  /** By a doubt's id: whether they're one person. */
  answers: Record<string, boolean>;
  /** Pairs something else already proved. */
  known?: [string, string][];
  /** Those the school has already come first, so a group keeps their id. */
  people: Comparable[];
}): { doubts: SamePersonDoubt[]; groups: Groups } {
  const groups = makeGroups();

  for (const [first, second] of known) {
    groups.join(first, second);
  }

  const compared = listPairs(people.map((person) => toPerson(person))).map(([first, second]) => ({
    pair: [first, second] satisfies [Person, Person],
    verdict: compare(first, second),
  }));

  for (const { pair, verdict } of compared) {
    if (verdict === "same") {
      groups.join(pair[0].person.id, pair[1].person.id);
    }
  }

  const doubts = listDoubts({
    asked: compared.filter(({ verdict }) => verdict === "ask").map(({ pair }) => pair),
    groups,
  });

  for (const { id, people: same } of doubts) {
    const [first = "", ...others] = same;

    if (answers[id]) {
      for (const other of others) {
        groups.join(first, other);
      }
    }
  }

  return { doubts, groups };
}
