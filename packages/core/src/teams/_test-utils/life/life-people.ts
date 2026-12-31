import { type ModelStay } from "../model-plans";

export type Role = "learns" | "owns" | "runs" | "writes";

/** One line of the company's list. Whoever leaves and joins again by themselves has another. */
export type Place = {
  /** Who signs in as them. */
  account: string | null;
  /** Who its address is of, by name. Null once a list that brought them was undone. */
  email: string | null;
  first: string | null;
  /** What they were when somebody took them out by hand, to give back. */
  held: { last: string | null; on: string; role: Role; since: string | null } | null;
  /** The database's own, only to say who comes first of two that are the same in every other way. */
  id: string;
  isOut: boolean;
  isYes: boolean;
  last: string | null;
  /** The list that brought them. */
  list: string | null;
  name: string;
  /** Their number at work, which a list knows them by. */
  number: string | null;
  role: Role;
  roleSince: string | null;
  stays: ModelStay[];
  /** By the count of all that happened, the last time somebody took them out or brought them back by hand. */
  touchedAt: number;
  /** Their place ended with their account, and nobody took them out since. */
  wentAlone: boolean;
};

/** What a list says of somebody. */
type Facts = Pick<Place, "first" | "number">;

export type Listed = {
  /** What moving it did, each by the id of whom, since two can have one name. */
  added: string[];
  agreedAt: number;
  agreedOn: string;
  changed: { after: Partial<Facts>; before: Partial<Facts>; who: string }[];
  ended: { last: string | null; role: Role; who: string }[];
  id: string;
  isUndone: boolean;
  /** Whoever was there already, and what it says of them. */
  known: { says: Partial<Facts>; who: string }[];
  /** What somebody said yes to, until our job moved it. */
  left: string[];
  people: Place[];
};

const RANK = { learns: 0, owns: 3, runs: 2, writes: 1 } as const;

export const holds = (role: Role, need: Role): boolean => RANK[role] >= RANK[need];

export const newPlace = (name: string, attrs: Partial<Place> = {}): Place => ({
  account: null,
  email: null,
  first: null,
  held: null,
  id: "",
  isOut: false,
  isYes: true,
  last: null,
  list: null,
  name,
  number: null,
  role: "learns",
  roleSince: null,
  stays: [],
  touchedAt: 0,
  wentAlone: false,
  ...attrs,
});
