import { type StatedLevel } from "@zoonk/core/learner/placement/placement-contract";
import { parseCefrScore } from "@zoonk/utils/cefr";
import { readStringArray } from "@zoonk/utils/json";

const OWN_LEVELS: readonly StatedLevel[] = [
  "advanced",
  "basic",
  "conversational",
  "intermediate",
  "none",
];

export type SetupLevel =
  | { kind: "own"; level: StatedLevel }
  | { kind: "tested" | "words"; text: string };

export function readOwnLevel(details: Record<string, unknown>): StatedLevel | null {
  return OWN_LEVELS.find((level) => level === details.level) ?? null;
}

/** A level test's result, then the level the learner picked, then the level their words gave. */
export function readSetupLevel(details: Record<string, unknown>): SetupLevel | null {
  const { level, levelNote } = details;
  const own = readOwnLevel(details);

  if (typeof level === "string" && parseCefrScore(level) !== null) {
    return { kind: "tested", text: level };
  }

  if (own && readStringArray(details.answered).includes("level")) {
    return { kind: "own", level: own };
  }

  if (typeof levelNote === "string" && levelNote.trim() !== "") {
    return { kind: "words", text: levelNote };
  }

  return own ? { kind: "own", level: own } : null;
}
