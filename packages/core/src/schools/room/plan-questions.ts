import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type CheckQuestion, type ClassFigure } from "@zoonk/ai/tasks/schools/school-class-schema";
import { type GivenQuestion } from "../work/assignment-content";

/** A table or a bar chart says the same in lines. What's only a drawing is asked from the teacher's page. */
function toLines(figure: ClassFigure | null): string | null {
  switch (figure?.kind) {
    case undefined:
      return "";
    case "table":
      return [figure.headers, ...figure.rows].map((row) => row.join(" · ")).join("\n");
    case "bars":
      return figure.labels
        .map((label, index) => `${label}: ${figure.values[index]} ${figure.unit}`)
        .join("\n");
    case "grid":
    case "strips":
      return null;
    default:
      return figure satisfies never;
  }
}

/** Which skill an answer counts for: only when the item says one for each of its parts, or has a single one. */
function findSkill({
  partCount,
  parts,
  skillIds,
}: {
  partCount: number;
  parts: readonly number[];
  skillIds: readonly string[];
}): string | null {
  const [only] = skillIds;

  if (only && skillIds.length === 1) {
    return only;
  }

  return parts.length === 1 && skillIds.length === partCount
    ? (skillIds[(parts[0] ?? 0) - 1] ?? null)
    : null;
}

/** A class plan's quick check as questions a room answers, with the letters its printed page has. */
export function toRoomQuestions({
  check,
  language,
  partCount,
  skillIds,
}: {
  check: readonly CheckQuestion[];
  language: string;
  partCount: number;
  skillIds: readonly string[];
}): GivenQuestion[] {
  return check.flatMap(({ board, figure, options, parts, question }): GivenQuestion[] => {
    const lines = toLines(figure);

    return lines === null
      ? []
      : [
          {
            citation: null,
            content: {
              context: [board, lines].filter(Boolean).join("\n\n") || null,
              fixedOrder: true,
              image: null,
              options: options.map(({ isCorrect, shows, text }) => ({
                isCorrect,
                misconception: isCorrect ? null : shows,
                reason: shows,
                text,
              })),
              question,
              select: 1,
              visual: null,
            },
            format: "multipleChoice",
            id: randomUUIDv7(),
            itemId: null,
            language,
            picture: null,
            points: 1,
            set: null,
            skillId: findSkill({ partCount, parts, skillIds }),
          },
        ];
  });
}
