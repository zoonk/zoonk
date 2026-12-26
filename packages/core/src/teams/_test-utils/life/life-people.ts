import { type ModelStay } from "../model-plans";

export type Role = "learns" | "owns" | "runs" | "writes";

/** One line of the company's list. Whoever leaves and joins again by themselves has another. */
export type Place = {
  /** Who signs in as them. */
  account: string | null;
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
};

export type Listed = {
  /** What moving it did. */
  added: string[];
  agreedAt: number;
  agreedOn: string;
  changed: { after: string; before: string | null; name: string }[];
  ended: { last: string | null; name: string; role: Role }[];
  id: string;
  isUndone: boolean;
  /** What somebody said yes to, until our job moved it. */
  left: string[];
  moved: { first: string; name: string }[];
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
  ...attrs,
});
