import "server-only";
import { z } from "zod";
import { type LessonPlace, lessonPlaceSchema } from "../../lesson-player/lesson-place-contract";
import { focusTimingSchema } from "../../player/contracts/completion-duration";
import { seal, unseal } from "../access/seal";
import { type toJson } from "./to-json";

/** `Work.place`. Where they are is sealed whole, since it holds words they wrote and haven't sent. */
const workPlaceSchema = z.object({
  /** When this sitting's page was opened. What was corrected since may not be what they see. */
  openedAt: z.coerce.date(),
  place: z.string().optional(),
  timing: focusTimingSchema,
});

export type WorkPlace = Omit<z.infer<typeof workPlaceSchema>, "place"> & { place?: LessonPlace };

export function readWorkPlace(work: { place: unknown; startedAt: Date }): WorkPlace {
  const saved = workPlaceSchema.safeParse(work.place).data;

  if (!saved) {
    return { openedAt: work.startedAt, timing: { activeAt: null, elapsedMs: 0 } };
  }

  const { place, ...sitting } = saved;

  return {
    ...sitting,
    ...(place && { place: lessonPlaceSchema.parse(JSON.parse(unseal(place))) }),
  };
}

export function toSavedPlace({ openedAt, place, timing }: WorkPlace): Parameters<typeof toJson>[0] {
  return { openedAt, timing, ...(place && { place: seal(JSON.stringify(place)) }) };
}
