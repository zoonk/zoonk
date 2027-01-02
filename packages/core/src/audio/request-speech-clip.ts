import "server-only";
import { randomUUID } from "node:crypto";
import { type MediaAsset, db, sql } from "@zoonk/db";
import { type SafeReturn } from "@zoonk/utils/error";
import { getOtherScript, inReadingScript } from "@zoonk/utils/reading-script";
import { type RefusedUsage } from "../entitlements/contract";
import { findLineReadingKey } from "../library/language/_utils/many-read-words";
import { getLearnerSession } from "../users/get-session";
import { findSpeechClip, toSpeechClip, voiceSpeechClip } from "./_utils/speech-clips";
import {
  NEW_SPEECH_CLIP_MAX_CHARACTERS,
  type SpeechClip,
  type SpeechClipInput,
  normalizeSpeechText,
  speechClipInputSchema,
} from "./speech-clip-contract";
import { getSpeechClipKey } from "./speech-clip-key";

type RequestSpeechClipResult =
  | { status: "unauthorized" }
  | { status: "invalid" }
  | { error: Error; status: "failed" }
  | RefusedUsage
  | { clip: SpeechClip; status: "ready" };

function toResult(
  voiced: SafeReturn<MediaAsset> | RefusedUsage | { status: "unauthorized" },
): RequestSpeechClipResult {
  if ("status" in voiced) {
    return voiced;
  }

  return voiced.error
    ? { error: voiced.error, status: "failed" }
    : { clip: toSpeechClip(voiced.data), status: "ready" };
}

/** Older clients ask for a missing bank recording as ordinary shared speech. */
async function isListeningPassage({ language, text }: { language: string; text: string }) {
  const passages = (
    await db.execute<{ passage: string }>(sql`
    SELECT message #>> '{}' AS passage
    FROM language_level_tests,
      LATERAL jsonb_path_query(content, '$.*[*] ? (@.skill == "listening").passage') AS message
    WHERE target_language = ${language} AND jsonb_typeof(message) = 'string'`)
  ).rows;

  const script = getOtherScript(language);

  return passages.some(
    ({ passage }) =>
      normalizeSpeechText(passage) === text ||
      (script &&
        normalizeSpeechText(inReadingScript({ language, script, text: passage })) === text),
  );
}

/**
 * Requires a signed-in learner or guest. Call only after a learner action: a new clip spends AI help.
 * A failed clip carries its error, without the learner's words, for the caller to report.
 */
export async function requestSpeechClip(input: SpeechClipInput): Promise<RequestSpeechClipResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const parsed = speechClipInputSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const language = parsed.data.language;
  const text = normalizeSpeechText(parsed.data.text);
  const ownerId = parsed.data.personal ? session.user.id : null;

  const romanization = ownerId ? null : (parsed.data.romanization ?? null);

  const readingKey = romanization
    ? await findLineReadingKey({ language, line: text, romanization })
    : "";

  const reuseKey = getSpeechClipKey({ language, ownerId, readingKey, text });
  const stored = await findSpeechClip(reuseKey);

  if (stored) {
    return { clip: toSpeechClip(stored), status: "ready" };
  }

  if (
    parsed.data.text.length > NEW_SPEECH_CLIP_MAX_CHARACTERS ||
    (!ownerId && (await isListeningPassage({ language, text })))
  ) {
    return { status: "invalid" };
  }

  const created = await voiceSpeechClip({
    analytics: { distinctId: session.user.id, traceId: randomUUID() },
    language,
    ownerId,
    ...(readingKey ? { reading: { romanization } } : {}),
    reuseKey,
    text,
    waitingLearnerId: session.user.id,
  });

  return toResult(created);
}
