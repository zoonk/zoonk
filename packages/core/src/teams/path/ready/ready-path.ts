import { type PathThing } from "../path-contract";

/** A first month to start from. It names no course or practice, since each company picks its own. */
export type ReadyPath = {
  id: string;
  words: Record<"en" | "pt", { things: readonly PathThing[]; title: string }>;
};

type When = { at?: string; day: number };
type Who = "buddy" | "lead";

export const learn = ({ at, day }: When): PathThing => ({
  at: at ?? null,
  day,
  kind: "learn",
  trainingId: null,
});

export const practice = ({ at, day }: When): PathThing => ({
  at: at ?? null,
  day,
  kind: "practice",
  situationId: null,
});

export const meet = (words: string, { at, day, who }: When & { who: Who }): PathThing => ({
  at: at ?? null,
  day,
  kind: "meet",
  who: { kind: who },
  words,
});

export const todo = (words: string, { at, day, who }: When & { who?: Who }): PathThing => ({
  at: at ?? null,
  day,
  kind: "do",
  who: who ? { kind: who } : null,
  words,
});

export const say = (words: string, { at, day }: When): PathThing => ({
  at: at ?? null,
  day,
  kind: "say",
  who: { kind: "lead" },
  words,
});
