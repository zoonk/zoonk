import {
  type DrawnBoard,
  type DrawnExplanation,
  type DrawnOpening,
  drawnBoardSchema,
  drawnExplanationSchema,
  drawnOpeningSchema,
} from "@zoonk/core/library/drawings/drawn-contract";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type SnapshotScreen } from "./screen-list";

const situationsSchema = z.object({
  groups: z.array(z.object({ id: z.string(), label: z.string() })),
  items: z.array(
    z.object({ groupId: z.string(), id: z.string(), text: z.string(), why: z.string() }),
  ),
});

type Situations = z.infer<typeof situationsSchema>;

export type DrawnReview =
  | { drawn: DrawnBoard; explanation: string; kind: "board"; situations: Situations }
  | { drawn: DrawnExplanation; kind: "explanation"; title: string }
  | { drawn: DrawnOpening; kind: "opening"; text: string };

function wordsIn(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** A screen of a lesson on a drawing, as its approver judges it. Null for every other screen. */
export function readDrawnScreen({ content, kind }: SnapshotScreen): DrawnReview | null {
  if (kind === "explanation") {
    const drawn = drawnExplanationSchema.safeParse(content.drawn).data;
    return drawn ? { drawn, kind, title: wordsIn(content.title) } : null;
  }

  if (kind === "hook") {
    const drawn = drawnOpeningSchema.safeParse(content.drawn).data;
    return drawn ? { drawn, kind: "opening", text: wordsIn(content.text) } : null;
  }

  const fields = isJsonObject(content.fields) ? content.fields : {};
  const drawn = drawnBoardSchema.safeParse(fields.drawn).data;
  const situations = situationsSchema.safeParse(fields).data;
  const check = isJsonObject(content.check) ? content.check : {};

  return drawn && situations
    ? { drawn, explanation: wordsIn(check.explanation), kind: "board", situations }
    : null;
}
