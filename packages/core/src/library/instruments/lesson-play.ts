import { INSTRUMENT_IDENTITY_PREFIX, instrumentIdentityKey } from "./contract";
import { type LessonKey } from "./method/lesson-keys";
import { methodOf } from "./method/method-of";
import { type InstrumentId, instrumentIdSchema } from "./play-contract";
import { type PlayScore } from "./play-score-contract";
import { scorePlay } from "./score-play";

/** The tune every path teaches in its first chapter. */
const FIRST_TUNE = "mary-had-a-little-lamb" satisfies LessonKey;

/** What an instrument's lesson teaches to play, found by its identity. Null for any other lesson. */
export function findLessonPlay(identityKey: string): PlayScore | null {
  if (!identityKey.startsWith(INSTRUMENT_IDENTITY_PREFIX)) {
    return null;
  }

  const [id, key] = identityKey.slice(INSTRUMENT_IDENTITY_PREFIX.length).split(":");
  const instrument = instrumentIdSchema.safeParse(id).data;
  const lesson = instrument && methodOf(instrument).find((item) => item.key === key);
  const taught = lesson && (lesson.shows[0] ?? lesson.play[0]);

  if (!taught) {
    return null;
  }

  const { tune: _tune, ...part } = taught;
  return scorePlay({ instrument, parts: [part] });
}

export function findFirstTunePlay(instrument: InstrumentId): PlayScore | null {
  return findLessonPlay(instrumentIdentityKey({ instrument, key: FIRST_TUNE }));
}
