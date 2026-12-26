import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { z } from "zod";
import { toJson } from "../work/to-json";

/** More than anyone pastes on purpose, and few enough to stay a small row. */
const MOST_PASTES = 20;

/** `Work.place` of a text, while it's written. */
const placeSchema = z.object({
  /** When a long piece of it was pasted, by our clock. A fact, and never a verdict. */
  pastedAt: z.array(z.iso.datetime()).default([]),
  /** The photos of a page a model was already asked to read, by their names. */
  photosRead: z.array(z.string()).default([]),
});

type TextPlace = z.output<typeof placeSchema>;

function readTextPlace({ place }: { place: unknown }): TextPlace {
  return placeSchema.safeParse(place).data ?? { pastedAt: [], photosRead: [] };
}

export function readPastes(work: { place: unknown }): string[] {
  return readTextPlace(work).pastedAt;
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
  const place = readTextPlace(work);
  const last = Date.parse(place.pastedAt.at(-1) ?? "");

  // The draft and the hand-in a moment later both say it, and it was one paste.
  return hasPasted && !(now.getTime() - last < MS_PER_MINUTE)
    ? {
        place: toJson({
          ...place,
          pastedAt: [...place.pastedAt, now.toISOString()].slice(-MOST_PASTES),
        }),
      }
    : {};
}

/** The place with one more photo read. Null when any of these tries had it read already. */
export function addPhotoRead({
  name,
  tries,
  work,
}: {
  name: string;
  tries: readonly { place: unknown }[];
  work: { place: unknown };
}): ReturnType<typeof toJson> | null {
  const place = readTextPlace(work);

  return tries.some((one) => readTextPlace(one).photosRead.includes(name))
    ? null
    : toJson({ ...place, photosRead: [...place.photosRead, name] });
}
