import "server-only";
import { STUDENT_TRANSCRIBER } from "@zoonk/ai/_utils/ai-exit";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { runSchoolCapability } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { askAboutStudent } from "../ai/ask-about-student";
import { defineSchoolTask } from "../phone/define-school-task";
import { toJson } from "../work/to-json";
import { followReading, listTextWords } from "./follow-reading";
import { MAX_PIECE_BYTES, type PieceOfVoice, measurePiece } from "./piece-of-voice";
import { seeReadingPlace } from "./read-aloud";
import { type ReadingPlace, addPiece, readPlace, takePiece } from "./reading-place";

export type HeardPiece =
  /** How many words of the text are behind them. */
  { at: number; status: "heard" } | { status: "notThere" | "unreadable" };

/** A start is refused long before this, so no child reaches it: it stops a microphone left open. */
const MOST_MINUTES_A_TRY = 40;

type Attempt = { attemptId: string; schoolId: string; workId: string };

/** Their place, held until `change` is saved. Null once this attempt is over, or for one that never began. */
function changePlace(
  { attemptId, schoolId, workId }: Attempt,
  change: (place: ReadingPlace) => ReadingPlace | null,
) {
  return workInSchool(schoolId, async ({ db }) => {
    await db.execute(sql`SELECT id FROM works WHERE id = ${workId}::uuid FOR UPDATE`);
    const work = await db.query.works.findFirst({ where: { id: workId } });
    const read = work?.state === "started" ? readPlace(work) : null;
    const place = read?.attemptId === attemptId ? read : null;
    const next = place && change(place);

    if (next) {
      foundRow(
        await db
          .update(tables.works)
          .set({ place: toJson(next) })
          .where(eq(tables.works.id, workId))
          .returning({ id: tables.works.id }),
      );
    }

    return place && { next, place };
  });
}

/**
 * Counts a piece before anyone is asked to hear it, so two at once can't both be. One sent again after a lost
 * answer moves nothing, and one whose hearing never ended costs the reading its number.
 */
function claimPiece({
  number,
  piece: { ms },
  ...work
}: Attempt & { number: number; piece: PieceOfVoice }) {
  return changePlace(work, (place) => {
    if (place.hearing === number) {
      return { ...place, hearing: null, isBroken: true };
    }

    const isTooLong = place.sentMs + ms > MOST_MINUTES_A_TRY * MS_PER_MINUTE;
    return place.pieces === number && !isTooLong ? takePiece({ ms, place }) : null;
  });
}

/**
 * Hears a few seconds of someone reading and says how far they got. The sound is only ever in this request's
 * memory: it goes to the one model that keeps nothing, and nothing here saves it, logs it or hands it on, so
 * a server that stops in the middle leaves nothing behind. What's saved is a position in the text.
 */
export async function hearPiece({
  attemptId,
  audio,
  number,
  workId,
}: {
  /** The one `startReading` gave. */
  attemptId: string;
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

  const { language, schoolId, text } = reading;
  const work = { attemptId, schoolId, workId };
  const claimed = await claimPiece({ ...work, number, piece });

  if (!claimed) {
    return { status: "notThere" };
  }

  if (claimed.next?.hearing !== number) {
    return { at: claimed.place.at, status: "heard" };
  }

  // Null when it wasn't heard, or when somebody at home said no meanwhile, and then the reading gets no number.
  const said = await askAboutStudent({
    ask: () =>
      transcribeSpeech({
        analytics: { contentScope: "personal" },
        audio,
        language,
        model: STUDENT_TRANSCRIBER,
      }),
    tool: "readAloud",
    workId,
  });

  const heard = said?.data.text ?? null;
  const words = listTextWords(text);

  const saved = await changePlace(work, (place) => {
    // It was given up on while this was being heard.
    if (place.hearing !== number) {
      return null;
    }

    const { at, missed } = place;

    return {
      ...addPiece({ hasWords: Boolean(heard), piece, place }),
      ...followReading({ at, heard: heard ?? "", language, missed, words }),
      isBroken: place.isBroken || heard === null,
    };
  });

  return saved ? { at: (saved.next ?? saved.place).at, status: "heard" } : { status: "notThere" };
}

const MOST_PIECES = 1000;

/** A few seconds of a student reading aloud, heard and gone. */
export const sendPieceOfVoice = defineSchoolTask({
  files: "one",
  input: z.strictObject({
    attemptId: uuidSchema(),
    number: z.int().min(0).max(MOST_PIECES),
    workId: uuidSchema(),
  }),
  name: "sendPieceOfVoice",
  /** How many words of the text are behind them. */
  output: z.object({ at: z.int() }),
  run: async (sent, { files: [audio] }) => {
    if (!audio || audio.bytes.byteLength > MAX_PIECE_BYTES) {
      return { reason: "unreadable", status: "refused" };
    }

    const heard = await hearPiece({ ...sent, audio: audio.bytes });

    if (heard.status === "heard") {
      return { data: { at: heard.at }, status: "ready" };
    }

    return heard.status === "notThere"
      ? { status: "notFound" }
      : { reason: heard.status, status: "refused" };
  },
});
