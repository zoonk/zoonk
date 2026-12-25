import "server-only";
import { createHmac } from "node:crypto";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { z } from "zod";
import {
  type Channel,
  type ProviderEvent,
  type SendOutcome,
  askProvider,
  readRefusal,
} from "./channel";

const API = "https://api.twilio.com/2010-04-01";

/** Twilio's own numbers for a phone nobody has, one that takes no texts, and one that asked to stop. */
const REFUSED = {
  cantArrive: 21_614,
  invalid: 21_211,
  notAPhone: 21_214,
  stopped: 21_610,
} as const;

const NOBODY_THERE = new Set<number>([REFUSED.cantArrive, REFUSED.invalid, REFUSED.notAPhone]);

const sentSchema = z.object({ sid: z.string() });
const refusedSchema = z.object({ code: z.number() });

const listSchema = z.object({
  messages: z.array(z.object({ body: z.string(), sid: z.string(), status: z.string() })),
});

type Account = {
  accountSid: string;
  authToken: string;
  messagingServiceSid: string;
  /** Where Twilio says what became of one, which its own signature covers. */
  reportUrl: string;
};

const NOT_DELIVERED = new Set(["failed", "undelivered"]);

function readRefused(status: number, body: unknown): SendOutcome {
  const refused = refusedSchema.safeParse(body);

  if (refused.success && NOBODY_THERE.has(refused.data.code)) {
    return { result: "gone" };
  }

  return refused.success && refused.data.code === REFUSED.stopped
    ? { result: "stopped" }
    : readRefusal(status);
}

/** A text message, by Twilio. Nothing goes by it until the account's keys are there. */
export function openTexts({
  accountSid,
  authToken,
  messagingServiceSid,
  reportUrl,
}: Account): Channel {
  const messages = `${API}/Accounts/${accountSid}/Messages.json`;

  const ask = (url: string, form?: URLSearchParams) =>
    askProvider(url, {
      body: form,
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
      },
      method: form ? "POST" : "GET",
    });

  const text = async (form: Record<string, string>): Promise<SendOutcome> => {
    const sending = new URLSearchParams({ MessagingServiceSid: messagingServiceSid, ...form });
    const answer = await ask(messages, sending);

    if (!answer) {
      return { result: "unknown" };
    }

    const { body, response } = answer;

    if (!response.ok) {
      return readRefused(response.status, body);
    }

    const sent = sentSchema.safeParse(body);
    return sent.success ? { providerId: sent.data.sid, result: "sent" } : { result: "unknown" };
  };

  return {
    kind: "text",
    lookUp: async ({ address, at, url }) => {
      const query = new URLSearchParams({ To: address });
      query.set("DateSent>", toIsoDay(at));
      const listed = await ask(`${messages}?${query}`);
      const read = listSchema.safeParse(listed?.body);
      // Each message has an address of its own in it, so it says which one it was.
      const found = read.data?.messages.find((message) => message.body.includes(url));

      if (!found) {
        return { result: "unknown" };
      }

      return NOT_DELIVERED.has(found.status)
        ? { result: "returned" }
        : { providerId: found.sid, result: "sent" };
    },
    send: async ({ address, reference, school, title, url, words }) => {
      const report = new URL(reportUrl);
      report.searchParams.set("reference", reference);

      return text({
        Body: [`${school}: ${title}`, words, url].filter(Boolean).join("\n"),
        StatusCallback: report.toString(),
        To: address,
      });
    },
    writeBack: ({ address, words }) => text({ Body: words, To: address }),
  };
}

/** Whether Twilio wrote it: the address it called and what it sent, in order, with the account's own secret. */
export function isFromTwilio({
  authToken,
  form,
  signature,
  url,
}: {
  authToken: string;
  form: Readonly<Record<string, string>>;
  signature: string | null;
  url: string;
}): boolean {
  const signed = Object.entries(form)
    .toSorted(([a], [b]) => (a < b ? -1 : 1))
    .reduce((text, [key, value]) => `${text}${key}${value}`, url);

  return matchesSharedSecret(
    createHmac("sha1", authToken).update(signed).digest("base64"),
    signature,
  );
}

const REPORTS: Partial<Record<string, "returned" | "sent">> = {
  delivered: "sent",
  failed: "returned",
  sent: "sent",
  undelivered: "returned",
};

/** What became of one we sent, or an answer to it. */
export function readTwilioEvent({
  form,
  reference,
}: {
  form: Readonly<Record<string, string>>;
  /** From the address it called. */
  reference: string | null;
}): ProviderEvent | null {
  const result = REPORTS[form.MessageStatus ?? ""];

  if (reference) {
    return result ? { kind: "report", reference, result } : null;
  }

  return form.From && form.MessageSid
    ? {
        channel: "text",
        choice: null,
        from: form.From,
        id: form.MessageSid,
        kind: "reply",
        quotes: null,
        // Twilio reads "stop" in many languages by itself and tells us with the message.
        stops: form.OptOutType === "STOP",
        voice: null,
        words: form.Body ?? "",
      }
    : null;
}
