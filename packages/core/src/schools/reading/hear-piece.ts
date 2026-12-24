import "server-only";
import { STUDENT_TRANSCRIBER } from "@zoonk/ai/_utils/ai-exit";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { runSchoolCapability } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { askForTeacher } from "../ai/ask-about-student";
import { toJson } from "../work/to-json";
import { followReading, listTextWords } from "./follow-reading";
import { type PieceOfVoice, measurePiece } from "./piece-of-voice";
import { seeReadingPlace } from "./read-aloud";
import { type ReadingPlace, addPiece, readPlace } from "./reading-place";

export type HeardPiece =
  /** How many words of the text are behind them. */
  { at: number; status: "heard" } | { status: "notThere" | "unreadable" };

type Reading = NonNullable<ReturnType<typeof seeReadingPlace.output.parse>>;

/** The next place, or null for a piece that already counted or a reading that's over. */
function toNext({
  heard,
  number,
  piece,
  place,
  reading,
}: {
  /** Null when nobody could listen. */
  heard: string | null;
  number: number;
  piece: PieceOfVoice;
  place: ReadingPlace | null;
  reading: Reading;
}): ReadingPlace | null {
  if (!place || place.pieces !== number) {
    return null;
  }

  const { language, text } = reading;
  const { at, missed } = place;
  const words = listTextWords(text);
  const read = followReading({ at, heard: heard ?? "", language, missed, words });

  return {
    ...addPiece({ hasWords: Boolean(heard), piece, place }),
    ...read,
    isBroken: place.isBroken || heard === null,
  };
}

/**
 * Hears a few seconds of someone reading and says how far they got. The sound is only ever in this request's
 * memory: it goes to the one model that keeps nothing, and nothing here saves it, logs it or hands it on, so
 * a server that stops in the middle leaves nothing behind. What's saved is a position in the text.
 */
export async function hearPiece({
  audio,
  number,
  workId,
}: {
  audio: Uint8Array;
  /** Which piece it is, from 0, so one sent again counts once. */
  number: number;
  workId: string;
}): Promise<HeardPiece> {
  const piece = measurePiece(audio);

  if (!piece) {
    return { status: "unreadable" };
  }

  const seen = await runSchoolCapability({ capability: seeReadingPlace, sent: { workId } });
  const reading = seen.status === "ready" ? seeReadingPlace.output.parse(seen.data) : null;

  if (!reading) {
    return { status: "notThere" };
  }

  const { language, schoolId } = reading;

  const { data, error } = await safeAsync(() =>
    askForTeacher({
      ask: () =>
        transcribeSpeech({
          analytics: { contentScope: "personal" },
          audio,
          language,
          model: STUDENT_TRANSCRIBER,
        }),
      schoolId,
      tool: "readAloud",
      workId,
    }),
  );

  if (error) {
    reportFailure("A piece of a reading aloud wasn't heard, so it gets no number", {
      error: withoutPayload(error),
    });
  }

  const at = await workInSchool(schoolId, async ({ db }) => {
    await db.$queryRaw`SELECT id FROM works WHERE id = ${workId}::uuid FOR UPDATE`;
    const work = await db.work.findUnique({ where: { id: workId } });
    const place = work?.state === "started" ? readPlace(work) : null;
    const next = toNext({ heard: data?.data.text ?? null, number, piece, place, reading });

    if (next) {
      await db.work.update({ data: { place: toJson(next) }, where: { id: workId } });
    }

    return (next ?? place)?.at ?? null;
  });

  return at === null ? { status: "notThere" } : { at, status: "heard" };
}
