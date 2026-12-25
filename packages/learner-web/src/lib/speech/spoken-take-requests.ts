"use client";

import {
  type SpokenTakeDispute,
  type SpokenTakeRecording,
} from "@zoonk/core/spoken-takes/spoken-take-contract";
import {
  type SpokenDisputeOutcome,
  type SpokenRecordingOutcome,
  type SpokenTakeRequests,
} from "@zoonk/learn/speech/spoken-dispute";
import { httpStatus } from "@zoonk/utils/http-status";
import { postFromBrowser, sendFromBrowser } from "../api/browser-api";

function takePath(takeId: string, action: "dispute" | "recording") {
  return `/v1/spoken-takes/${encodeURIComponent(takeId)}/${action}` as const;
}

async function readJson<T>(response: Response): Promise<T | null> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The API validates its successful responses with the spoken take schemas.
  return (await response.json().catch(() => null)) as T | null;
}

/**
 * A take the server can't find (already counted and gone, or never disputable) keeps its verdict.
 * The request outlives the page, so a tap just before leaving still reaches the server before the
 * lesson's next visit counts the take.
 */
async function requestSpokenDispute(takeId: string): Promise<SpokenDisputeOutcome> {
  const response = await sendFromBrowser({
    keepalive: true,
    method: "POST",
    path: takePath(takeId, "dispute"),
  });

  if (response?.status === httpStatus.notFound) {
    return { status: "counted" };
  }

  const body = response?.ok ? await readJson<SpokenTakeDispute>(response) : null;

  if (!body) {
    return { status: "failed" };
  }

  return body.status === "disputed"
    ? { recording: body.recording, status: "disputed" }
    : { status: "counted" };
}

async function sendSpokenRecording({
  audio,
  takeId,
}: {
  audio: Blob;
  takeId: string;
}): Promise<SpokenRecordingOutcome> {
  const form = new FormData();
  form.set("audio", audio);

  const response = await postFromBrowser({ body: form, path: takePath(takeId, "recording") });
  const body = response?.ok ? await readJson<SpokenTakeRecording>(response) : null;

  return body?.status ?? "failed";
}

/** From the browser, as a spoken answer goes: the API holds the take and its recording. */
export const SPOKEN_TAKE_REQUESTS: SpokenTakeRequests = {
  dispute: requestSpokenDispute,
  sendRecording: sendSpokenRecording,
};
