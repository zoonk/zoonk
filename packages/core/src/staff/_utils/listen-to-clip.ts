import "server-only";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type ClipEndingCheck, checkClipEnding } from "@zoonk/ai/tasks/audio/check-clip-ending";
import { type ClipReadingCheck, checkClipReading } from "@zoonk/ai/tasks/audio/check-clip-reading";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type VocabularyModel, type toClipData } from "../content-fixes/handlers/vocabulary-row";

const DOWNLOAD_TIMEOUT_MS = 8000;
const LISTEN_TIMEOUT_MS = 20_000;
const AUDIT_MODEL = "google/gemini-3.8-flash";
const AUDIO_MEDIA_TYPE = "audio/mpeg";

export type StoredClip = {
  audio: ReturnType<typeof toClipData>;
  id: string;
  language: string;
  model: VocabularyModel;
  text: string;
};

function uncheckedClip({
  clip: { id, model },
  error,
  reason,
}: {
  clip: StoredClip;
  error?: Error;
  reason: string;
}) {
  const entry = { id, model, reason };
  const statusCode = error && "statusCode" in error ? error.statusCode : undefined;

  logWarning("staff.audit-clips.unchecked", {
    ...entry,
    errorName: error?.name,
    statusCode: typeof statusCode === "number" ? statusCode : undefined,
  });

  return { entry, status: "unchecked" } as const;
}

function failureReason({
  operation,
  signal,
}: {
  operation: "Download" | "Listen";
  signal: AbortSignal;
}) {
  return signal.aborted ? `${operation} timed out.` : `${operation} failed.`;
}

async function downloadClip({ signal, url }: { signal: AbortSignal; url: string }) {
  const response = await fetch(url, { redirect: "error", signal });

  if (!response.ok) {
    return { reason: `Download returned HTTP ${String(response.status)}.` };
  }

  const audio = new Uint8Array(await response.arrayBuffer());

  if (audio.length === 0) {
    return { reason: "Download returned an empty clip." };
  }

  const [contentType] = response.headers.get("content-type")?.split(";") ?? [];
  const mediaType = contentType?.startsWith("audio/") ? contentType : AUDIO_MEDIA_TYPE;

  return { audio, mediaType };
}

/**
 * Each check listens on its own, in its own workflow step: the ending for speech or sounds around
 * the text, the reading for another word or another language's sounds.
 */
type ListenInput = Parameters<typeof checkClipReading>[0];

type Verdict =
  | { added: ClipEndingCheck["added"]; heard: string }
  | { reading: ClipReadingCheck["reading"]; readingHeard: string };

type Listen = (input: ListenInput) => Promise<{ costUsd: number; verdict: Verdict }>;

const CHECKS: Record<"added" | "reading", Listen> = {
  added: async (input) => {
    const { data, provenance } = await checkClipEnding(input);
    return { costUsd: provenance.costUsd ?? 0, verdict: { added: data.added, heard: data.heard } };
  },
  reading: async (input) => {
    const { data, provenance } = await checkClipReading(input);

    return {
      costUsd: provenance.costUsd ?? 0,
      verdict: { reading: data.reading, readingHeard: data.heard },
    };
  },
};

export type Check = keyof typeof CHECKS;

type Verdicts = {
  added: ClipEndingCheck["added"] | null;
  reading: ClipReadingCheck["reading"] | null;
};

export function needsRevoice({ added, reading }: Verdicts) {
  return (added !== null && added !== "none") || (reading !== null && reading !== "right");
}

/** A clip that already needs a new recording skips its other check. */
export function nextCheck(audit: Verdicts | null): Check | null {
  if (!audit?.added) {
    return "added";
  }

  return audit.reading || needsRevoice(audit) ? null : "reading";
}

export function withVerdict(audit: Verdicts | null, verdict: Verdict): Verdicts {
  return {
    added: "added" in verdict ? verdict.added : (audit?.added ?? null),
    reading: "reading" in verdict ? verdict.reading : (audit?.reading ?? null),
  };
}

export async function listenToClip({
  audioUrl,
  check,
  clip,
}: {
  audioUrl: string;
  check: Check;
  clip: StoredClip;
}) {
  const downloadSignal = AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS);
  const download = await safeAsync(() => downloadClip({ signal: downloadSignal, url: audioUrl }));

  if (download.error) {
    return uncheckedClip({
      clip,
      error: download.error,
      reason: failureReason({ operation: "Download", signal: downloadSignal }),
    });
  }

  if (download.data.reason !== undefined) {
    return uncheckedClip({ clip, reason: download.data.reason });
  }

  const { audio, mediaType } = download.data;
  const abortSignal = AbortSignal.timeout(LISTEN_TIMEOUT_MS);

  const listen = await safeAsync(() =>
    CHECKS[check]({
      abortSignal,
      analytics: { contentScope: "shared" },
      audio,
      language: clip.language,
      mediaType,
      model: AUDIT_MODEL,
      // Flex held nearly every Gemini 3.8 Flash call past this listen's timeout (Nov 2026), and
      // audits reuse saved verdicts, so only a rare full sweep would save its half price.
      serviceTier: chooseServiceTier({ wait: "soon" }),
      text: clip.text,
    }),
  );

  if (listen.error) {
    return uncheckedClip({
      clip,
      error: listen.error,
      reason: failureReason({ operation: "Listen", signal: abortSignal }),
    });
  }

  return { costUsd: listen.data.costUsd, status: "heard", verdict: listen.data.verdict } as const;
}
