"use client";

import { type SpeechClip } from "@zoonk/core/audio/speech-clip-contract";
import { type SpeechClipOutcome } from "@zoonk/learn/speech/speech-player-provider";
import { toWebOwnFileUrl } from "@zoonk/utils/user-blobs";
import { postFromBrowser } from "../api/browser-api";
import { readRefusedLimit } from "../api/refused-limit";

const FAILED: SpeechClipOutcome = { limit: null, status: "failed" };

async function toSpeechClipOutcome(response: Response): Promise<SpeechClipOutcome> {
  const body: unknown = await response.json().catch(() => null);

  if (response.ok) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The API validates successful responses with speechClipResponseSchema.
    const clip = body as SpeechClip | null;

    return clip
      ? { checking: clip.checking, status: "ready", url: toWebOwnFileUrl(clip.url) }
      : FAILED;
  }

  return { limit: readRefusedLimit({ body, status: response.status }), status: "failed" };
}

/** From the browser, so a clip that takes seconds never holds up the page's Server Actions. */
export async function requestSpeechClip({
  language,
  personal = false,
  romanization,
  text,
}: {
  language: string;
  personal?: boolean;
  romanization?: string;
  text: string;
}): Promise<SpeechClipOutcome> {
  const response = await postFromBrowser({
    body: { language, personal, text, ...(romanization && { romanization }) },
    path: "/v1/speech-clips",
  });

  return response ? toSpeechClipOutcome(response) : FAILED;
}
