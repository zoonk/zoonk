import "server-only";
import { createHmac } from "node:crypto";
import { EMAIL_BUTTON_STYLE, EMAIL_MUTED_COLOR, EMAIL_TEXT_STYLE } from "@zoonk/auth/email-style";
import { MailerError, sendEmail } from "@zoonk/mailer";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { z } from "zod";
import {
  type Channel,
  type OutgoingMessage,
  PROVIDER_TIMEOUT_MS,
  type ProviderEvent,
  type ReportedResult,
  readRefusal,
} from "./channel";

function toHtml({ action, language, school, stop, title, url, words }: OutgoingMessage): string {
  const body = words
    .split("\n")
    .filter(Boolean)
    .map((line) => `<p style="margin:0 0 12px;font-size:17px">${escapeHtml(line)}</p>`)
    .join("");

  return `<div dir="${getTextDirection(language)}" lang="${escapeHtml(language)}" style="${EMAIL_TEXT_STYLE}"><p style="margin:0 0 20px;color:${EMAIL_MUTED_COLOR}">${escapeHtml(school)}</p><p style="margin:0 0 12px;font-size:20px;font-weight:600">${escapeHtml(title)}</p>${body}<p style="margin:20px 0 32px"><a href="${escapeHtml(url)}" style="${EMAIL_BUTTON_STYLE};font-size:17px;padding:14px 24px">${escapeHtml(action)}</a></p><p style="margin:0;font-size:12px"><a href="${escapeHtml(stop.url)}" style="color:${EMAIL_MUTED_COLOR}">${escapeHtml(stop.words)}</a></p></div>`;
}

export const emailChannel: Channel = {
  kind: "email",
  send: async ({ address, ...message }) => {
    const { error } = await sendEmail({
      fromName: message.school,
      headers: {
        "List-Unsubscribe": `<${message.stop.oneClickUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
      htmlBody: toHtml(message),
      reference: message.reference,
      subject: message.title,
      timeoutMs: PROVIDER_TIMEOUT_MS,
      to: address,
    });

    if (!error) {
      return { providerId: null, result: "sent" };
    }

    return error instanceof MailerError ? readRefusal(error.status) : { result: "unknown" };
  },
};

const eventSchema = z.object({
  event_message: z.array(
    z.object({ email_info: z.object({ client_reference: z.string().optional() }) }),
  ),
  event_name: z.array(z.string()),
});

/** A full mailbox may take the next one. A spam report is a person asking us to stop. */
function toResult(event: string): ReportedResult | null {
  const name = event.toLowerCase().replaceAll(/[^a-z]/gu, "");

  if (name.includes("hardbounce")) {
    return "gone";
  }

  if (name.includes("softbounce")) {
    return "returned";
  }

  if (name.includes("feedback")) {
    return "stopped";
  }

  return name.includes("delivered") ? "sent" : null;
}

export function readEmailEvents(body: unknown): ProviderEvent[] {
  const read = eventSchema.safeParse(body);
  const result = read.success ? toResult(read.data.event_name[0] ?? "") : null;

  return read.success && result
    ? read.data.event_message.flatMap(({ email_info: { client_reference: reference } }) =>
        reference ? [{ kind: "report" as const, reference, result }] : [],
      )
    : [];
}

const SIGNED_FOR_MS = 5 * MS_PER_MINUTE;

/** Whether ZeptoMail wrote it, just now: `ts=…; s=…; s-algorithm=HmacSHA256` over the very bytes. */
export function isFromMailer({
  body,
  key,
  now,
  signature,
}: {
  body: string;
  key: string;
  now: Date;
  signature: string | null;
}): boolean {
  const parts = new Map(
    (signature ?? "").split(";").map((part) => {
      const [name = "", ...value] = part.trim().split("=");
      return [name.trim(), value.join("=")] as const;
    }),
  );

  const sentAt = Number(parts.get("ts"));

  if (!(Math.abs(now.getTime() - sentAt) <= SIGNED_FOR_MS)) {
    return false;
  }

  return matchesSharedSecret(
    createHmac("sha256", key).update(body).digest("base64"),
    decodeURIComponent(parts.get("s") ?? ""),
  );
}
