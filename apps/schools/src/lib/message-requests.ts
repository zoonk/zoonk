"use client";

import { type bookMeeting, type seeMeetingTimes } from "@zoonk/core/schools/meetings/book-meeting";
import { type answerMessage } from "@zoonk/core/schools/messages/answer-message";
import { type HeardAnswer } from "@zoonk/core/schools/messages/hear-answer";
import { type openMessage, type stopMessages } from "@zoonk/core/schools/messages/open-message";
import { type seeMessage } from "@zoonk/core/schools/messages/see-message";
import { type StoredAnswerFile } from "@zoonk/core/schools/messages/store-answer-file";
import { safeAsync } from "@zoonk/utils/error";
import { type z } from "zod";
import { fitFile } from "./fit-file";

type Capability =
  | typeof answerMessage
  | typeof bookMeeting
  | typeof openMessage
  | typeof seeMeetingTimes
  | typeof seeMessage
  | typeof stopMessages;

type Answered<Data> =
  | { data: Data; status: "ready" }
  | { reason: string; status: "refused" }
  | { status: "invalid" | "linkEnded" | "notFound" | "signedOut" };

/** Which message, and how this person may open it: by its own link, or as themselves. */
export type MessageAddress = { deliveryId?: string; link?: string };

/** Null when nothing came back, which a screen says as "try again". */
async function send<Answer>(path: string, body: BodyInit): Promise<Answer | null> {
  const { data } = await safeAsync(async () => {
    const response = await fetch(path, {
      body,
      ...(typeof body === "string" && { headers: { "Content-Type": "application/json" } }),
      method: "POST",
    });

    if (!response.ok) {
      throw new Error(`The page got ${response.status}`);
    }

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Our own route answers with what the capability gives.
    return (await response.json()) as Answer;
  });

  return data ?? null;
}

export function askMessage<Asked extends Capability>(
  name: string,
  { deliveryId, link }: MessageAddress,
  input?: Omit<z.input<Asked["input"]>, "deliveryId">,
  key?: string,
): Promise<Answered<z.output<Asked["output"]>> | null> {
  const asked = link ? input : { ...input, deliveryId };
  return send(`/api/messages/${name}`, JSON.stringify({ input: asked, key, link }));
}

function toForm({ deliveryId, link }: MessageAddress, file: File): FormData {
  const form = new FormData();
  form.set("file", file);
  form.set("delivery", deliveryId ?? "");

  if (link) {
    form.set("link", link);
  }

  return form;
}

type Stored = StoredAnswerFile | { status: "invalid" | "notFound" };

export async function sendAnswerFile(address: MessageAddress, file: File): Promise<Stored | null> {
  const fitted = await fitFile(file);

  return fitted
    ? send<Stored>("/api/message-files/new", toForm(address, fitted))
    : { status: "tooBig" };
}

export function hearSpoken(address: MessageAddress, file: File) {
  return send<{ data: HeardAnswer; status: "ready" } | { status: "invalid" | "notFound" }>(
    "/api/message-heard",
    toForm(address, file),
  );
}

/** A recording for a phone that has no voice of its own in this language. */
export async function fetchVoice({ deliveryId, link }: MessageAddress): Promise<Blob | null> {
  const { data } = await safeAsync(async () => {
    const response = await fetch("/api/message-voice", {
      body: JSON.stringify({ deliveryId, link }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });

    return response.ok ? response.blob() : null;
  });

  return data ?? null;
}
