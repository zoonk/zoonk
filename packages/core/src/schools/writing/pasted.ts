import { z } from "zod";
import { toJson } from "../work/to-json";

/** More than anyone pastes on purpose, and few enough to stay a small row. */
const MOST_PASTES = 20;

/** `Work.place` of a text: when a long piece of it was pasted, by our clock. A fact, and never a verdict. */
const placeSchema = z.object({ pastedAt: z.array(z.iso.datetime()) });

export function readPastes({ place }: { place: unknown }): string[] {
  return placeSchema.safeParse(place).data?.pastedAt ?? [];
}

/** Nothing to change when nothing was pasted since the last time it was kept. */
export function addPaste({
  hasPasted,
  now,
  work,
}: {
  hasPasted: boolean;
  now: Date;
  work: { place: unknown };
}): { place?: ReturnType<typeof toJson> } {
  return hasPasted
    ? { place: toJson({ pastedAt: [...readPastes(work), now.toISOString()].slice(-MOST_PASTES) }) }
    : {};
}
