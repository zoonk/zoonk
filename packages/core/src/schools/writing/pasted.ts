import { MS_PER_MINUTE } from "@zoonk/utils/date";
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
  const pastedAt = readPastes(work);
  const last = Date.parse(pastedAt.at(-1) ?? "");

  // The draft and the hand-in a moment later both say it, and it was one paste.
  return hasPasted && !(now.getTime() - last < MS_PER_MINUTE)
    ? { place: toJson({ pastedAt: [...pastedAt, now.toISOString()].slice(-MOST_PASTES) }) }
    : {};
}
