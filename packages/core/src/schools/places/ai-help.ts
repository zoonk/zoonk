import { findPlace } from "./find-place";
import { type PlaceFile } from "./place-file-schema";
import { AI_HELP, type AiHelp, type Grade } from "./place-schema";
import { matchGrade, ruleFor } from "./rule-for";
import { type Source } from "./source-schema";

/**
 * The help a student in this grade may get from AI: what the school chose, never past what the
 * place allows. It takes a code and not a place, so it always reads today's file, without the
 * school's changes: today's law covers old years, and renaming a grade doesn't lift it.
 */
export function limitAiHelp({
  asked,
  code,
  files,
  grade,
  use = "help",
}: {
  asked: AiHelp;
  code: string;
  files?: readonly PlaceFile[];
  grade: Grade;
  /** `listening`: telling what a student said aloud, which a place may allow where it allows no help. */
  use?: "help" | "listening";
}): { help: AiHelp; most: AiHelp; source: Source | null } {
  const { ai = [], stages } = findPlace({ code, files });
  const official = matchGrade({ grade, stages });
  const rule = official && ruleFor({ grade: official.key, rules: ai, stages });
  const limit = use === "listening" ? (rule?.listens ?? rule?.most) : rule?.most;
  const most = limit ?? "on";
  const help = AI_HELP[Math.min(AI_HELP.indexOf(asked), AI_HELP.indexOf(most))] ?? "off";

  return { help, most, source: rule?.source ?? null };
}
