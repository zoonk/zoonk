import "server-only";
import { createHmac } from "node:crypto";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { z } from "zod";
import {
  type Channel,
  type OutgoingMessage,
  PROVIDER_TIMEOUT_MS,
  type ProviderEvent,
  type SendOutcome,
  askProvider,
  readRefusal,
} from "./channel";

const API = "https://graph.facebook.com/v24.0";

/**
 * What WhatsApp approved ahead for a business to write first, in each language. `child_away` has the child's
 * name in it and three buttons, and `school_message` the first line, the words and a link.
 */
const TEMPLATES = { childAway: "child_away", message: "school_message" } as const;

/** Its names for the languages it wants a country for. */
const LANGUAGE_CODES: Partial<Record<string, string>> = { en: "en_US", pt: "pt_BR", zh: "zh_CN" };

/** The answers that mean "too many now": the account's limit, and one phone's. */
const BUSY = { account: 80_007, app: 4, phone: 131_056, sending: 130_429 } as const;
const BUSY_CODES = new Set<number>(Object.values(BUSY));

const sentSchema = z.object({
  /** Whom it went to as WhatsApp writes it, which is how their answer comes. */
  contacts: z.array(z.object({ wa_id: z.string() })).default([]),
  messages: z.array(z.object({ id: z.string() })).min(1),
});

const refusedSchema = z.object({ error: z.object({ code: z.number() }) });

type Account = { accessToken: string; phoneNumberId: string };

const toText = (text: string) => ({ text, type: "text" });

function toTemplate({ child, choices, language, title, url, words }: OutgoingMessage) {
  const base = language.split("-", 1)[0] ?? language;
  const code = LANGUAGE_CODES[base] ?? base;

  // Its button already has everything before the `#`, so only what's after it is ours to fill.
  const link = url.slice(url.indexOf("#") + 1);

  return child && choices.length > 0
    ? {
        components: [
          { parameters: [toText(child)], type: "body" },
          ...choices.map(({ payload }, index) => ({
            index: String(index),
            parameters: [{ payload, type: "payload" }],
            sub_type: "quick_reply",
            type: "button",
          })),
        ],
        language: { code },
        name: TEMPLATES.childAway,
      }
    : {
        components: [
          { parameters: [toText(title), toText(words.replaceAll(/\s+/gu, " "))], type: "body" },
          { index: "0", parameters: [toText(link)], sub_type: "url", type: "button" },
        ],
        language: { code },
        name: TEMPLATES.message,
      };
}

/** WhatsApp's own Cloud API. Nothing goes by it until the account's keys are there. */
export function openWhatsApp({ accessToken, phoneNumberId }: Account): Channel {
  const post = async (address: string, message: object): Promise<SendOutcome> => {
    const answer = await askProvider(`${API}/${phoneNumberId}/messages`, {
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: address.replace(/^\+/u, ""),
        ...message,
      }),
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      method: "POST",
    });

    if (!answer) {
      return { result: "unknown" };
    }

    const { body, response } = answer;

    if (!response.ok) {
      const refused = refusedSchema.safeParse(body);
      const isBusy = refused.success && BUSY_CODES.has(refused.data.error.code);
      return isBusy ? { result: "busy" } : readRefusal(response.status);
    }

    const sent = sentSchema.safeParse(body);

    if (!sent.success) {
      return { result: "unknown" };
    }

    const { contacts, messages } = sent.data;
    const [contact] = contacts;

    return {
      ...(contact && { phone: `+${contact.wa_id}` }),
      providerId: messages[0]?.id ?? null,
      result: "sent",
    };
  };

  return {
    kind: "whatsapp",
    send: (message) =>
      post(message.address, {
        biz_opaque_callback_data: message.reference,
        template: toTemplate(message),
        type: "template",
      }),
    // Within a day of their own message, WhatsApp takes words nobody approved ahead.
    writeBack: ({ address, words }) => post(address, { text: { body: words }, type: "text" }),
  };
}

const repliedSchema = z.object({
  audio: z.object({ id: z.string() }).optional(),
  button: z.object({ payload: z.string(), text: z.string() }).optional(),
  context: z.object({ id: z.string().optional() }).optional(),
  // Left out for someone who goes by a username, whose phone we can't know.
  from: z.string().optional(),
  id: z.string(),
  text: z.object({ body: z.string() }).optional(),
});

const reportedSchema = z.object({
  biz_opaque_callback_data: z.string().optional(),
  recipient_id: z.string().optional(),
  status: z.string(),
});

const valueSchema = z.object({
  messages: z.array(repliedSchema).default([]),
  statuses: z.array(reportedSchema).default([]),
});

const entrySchema = z.object({ changes: z.array(z.object({ value: valueSchema })) });
const eventSchema = z.object({ entry: z.array(entrySchema) });

const REPORTS: Partial<Record<string, "read" | "returned" | "sent">> = {
  delivered: "sent",
  failed: "returned",
  read: "read",
  sent: "sent",
};

/** Whether Meta wrote it: a digest of the very bytes, with the app's secret. */
export function isFromWhatsApp({
  appSecret,
  body,
  signature,
}: {
  appSecret: string;
  body: string;
  signature: string | null;
}): boolean {
  const expected = createHmac("sha256", appSecret).update(body).digest("hex");
  return matchesSharedSecret(`sha256=${expected}`, signature);
}

export function readWhatsAppEvents(body: unknown): ProviderEvent[] {
  const read = eventSchema.safeParse(body);

  if (!read.success) {
    return [];
  }

  const values = read.data.entry.flatMap(({ changes }) => changes.map(({ value }) => value));

  return values.flatMap(({ messages, statuses }): ProviderEvent[] => [
    ...statuses.flatMap(
      ({ biz_opaque_callback_data: reference, recipient_id: to, status }): ProviderEvent[] => {
        const result = REPORTS[status];

        return reference && result
          ? [{ kind: "report", ...(to && { phone: `+${to}` }), reference, result }]
          : [];
      },
    ),
    ...messages.flatMap(({ audio, button, context, from, id, text }): ProviderEvent[] =>
      from
        ? [
            {
              channel: "whatsapp",
              choice: button?.payload ?? null,
              from: `+${from}`,
              id,
              kind: "reply",
              quotes: context?.id ?? null,
              stops: false,
              voice: audio?.id ?? null,
              words: text?.body ?? button?.text ?? "",
            },
          ]
        : [],
    ),
  ]);
}

const mediaSchema = z.object({ mime_type: z.string(), url: z.url() });

/** What someone recorded on WhatsApp. Its address works for a few minutes and asks for our key. */
export async function readWhatsAppVoice({
  accessToken,
  id,
}: {
  accessToken: string;
  id: string;
}): Promise<{ bytes: Uint8Array; type: string }> {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const signal = AbortSignal.timeout(PROVIDER_TIMEOUT_MS);
  const found = await fetch(`${API}/${id}`, { headers, signal });
  const { mime_type: type, url } = mediaSchema.parse(await found.json());
  const recording = await fetch(url, { headers, signal });

  if (!recording.ok) {
    throw new Error(`WhatsApp answered ${recording.status} for a recording`);
  }

  return { bytes: new Uint8Array(await recording.arrayBuffer()), type };
}
