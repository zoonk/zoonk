import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type OutgoingMessage } from "./channel";
import { isFromMailer, readEmailEvents } from "./email";
import { isFromTwilio, openTexts, readTwilioEvent } from "./text";
import { isFromWhatsApp, openWhatsApp, readWhatsAppEvents } from "./whatsapp";

const LINK = "signed-link";

const MESSAGE: OutgoingMessage & { address: string } = {
  action: "Answer",
  address: "+15125550142",
  child: "Ava",
  choices: [
    { label: "Sick", payload: `${LINK}:sick` },
    { label: "Coming later", payload: `${LINK}:later` },
    { label: "I didn’t know", payload: `${LINK}:unknown` },
  ],
  language: "pt-BR",
  reference: "copy.try",
  school: "Riverside School",
  stop: { oneClickUrl: "https://example.com/stop", url: "https://example.com", words: "Stop" },
  title: "Ava isn’t at school",
  url: `https://example.com/m#${LINK}`,
  words: "What happened?",
};

const texts = openTexts({
  accountSid: "AC1",
  authToken: "token",
  messagingServiceSid: "MG1",
  reportUrl: "https://api.example.com/messages/text",
});

const whatsapp = openWhatsApp({ accessToken: "token", phoneNumberId: "1" });

const fetched = vi.fn<typeof fetch>();

function answers(status: number, body: unknown) {
  fetched.mockResolvedValue(Response.json(body, { status }));
  vi.stubGlobal("fetch", fetched);
}

function readSentBody(): unknown {
  const body = fetched.mock.calls.at(-1)?.[1]?.body;
  return JSON.parse(typeof body === "string" ? body : "{}");
}

describe("what a provider answers when we send", () => {
  afterEach(() => {
    fetched.mockReset();
    vi.unstubAllGlobals();
  });

  it.each([
    [201, { sid: "SM1" }, { providerId: "SM1", result: "sent" }],
    [429, { code: 20_429 }, { result: "busy" }],
    [400, { code: 21_211 }, { result: "gone" }],
    [400, { code: 21_610 }, { result: "stopped" }],
    [400, { code: 30_000 }, { result: "refused" }],
    // It may have gone, so it's never sent again.
    [500, {}, { result: "unknown" }],
    [201, {}, { result: "unknown" }],
  ])("a text: %i %j", async (status, body, outcome) => {
    answers(status, body);

    await expect(texts.send(MESSAGE)).resolves.toStrictEqual(outcome);
  });

  it.each([
    [200, { messages: [{ id: "wamid.1" }] }, { providerId: "wamid.1", result: "sent" }],
    [400, { error: { code: 131_056 } }, { result: "busy" }],
    [400, { error: { code: 100 } }, { result: "refused" }],
    [503, {}, { result: "unknown" }],
  ])("WhatsApp: %i %j", async (status, body, outcome) => {
    answers(status, body);

    await expect(whatsapp.send(MESSAGE)).resolves.toStrictEqual(outcome);
  });

  it("nothing at all, which is no reason to send it twice", async () => {
    fetched.mockRejectedValue(new TypeError("fetch failed"));
    vi.stubGlobal("fetch", fetched);

    await expect(texts.send(MESSAGE)).resolves.toStrictEqual({ result: "unknown" });
    await expect(whatsapp.send(MESSAGE)).resolves.toStrictEqual({ result: "unknown" });
  });

  it("finds a text it never answered for by the address inside it", async () => {
    const tried = { address: MESSAGE.address, at: new Date("2026-09-08"), url: MESSAGE.url };
    answers(200, { messages: [{ body: `Hi ${MESSAGE.url}`, sid: "SM2", status: "delivered" }] });

    await expect(texts.lookUp?.(tried)).resolves.toStrictEqual({
      providerId: "SM2",
      result: "sent",
    });

    answers(200, { messages: [{ body: "Another one", sid: "SM3", status: "delivered" }] });

    await expect(texts.lookUp?.(tried)).resolves.toStrictEqual({ result: "unknown" });
  });

  it("asks WhatsApp with the approved words, a button for each answer, and the child's name in its place", async () => {
    answers(200, { contacts: [{ wa_id: "5551987654" }], messages: [{ id: "wamid.1" }] });

    // Whoever answers does it from the number as WhatsApp writes it.
    await expect(whatsapp.send(MESSAGE)).resolves.toMatchObject({ phone: "+5551987654" });

    const sent = readSentBody();

    expect(sent).toMatchObject({
      biz_opaque_callback_data: "copy.try",
      template: {
        components: [
          { parameters: [{ text: "Ava" }] },
          { parameters: [{ payload: `${LINK}:sick` }] },
          { parameters: [{ payload: `${LINK}:later` }] },
          { parameters: [{ payload: `${LINK}:unknown` }] },
        ],
        language: { code: "pt_BR" },
        name: "child_away",
      },
      to: "15125550142",
    });
  });
});

describe("who is calling us", () => {
  it("is Twilio only with its own signature over what it sent", () => {
    const form = { Body: "yes", From: "+15125550142" };
    const url = "https://api.example.com/messages/text";

    const signature = createHmac("sha1", "token")
      .update(`${url}BodyyesFrom+15125550142`)
      .digest("base64");

    const check = (changes: Partial<Parameters<typeof isFromTwilio>[0]>) =>
      isFromTwilio({ authToken: "token", form, signature, url, ...changes });

    expect(check({})).toBe(true);
    expect(check({ form: { ...form, Body: "no" } })).toBe(false);
    expect(check({ authToken: "another" })).toBe(false);
    expect(check({ signature: null })).toBe(false);
  });

  it("is WhatsApp only with the digest of the very bytes", () => {
    const body = '{"entry":[]}';
    const signature = `sha256=${createHmac("sha256", "secret").update(body).digest("hex")}`;

    expect(isFromWhatsApp({ appSecret: "secret", body, signature })).toBe(true);
    expect(isFromWhatsApp({ appSecret: "secret", body: `${body} `, signature })).toBe(false);
    expect(isFromWhatsApp({ appSecret: "secret", body, signature: null })).toBe(false);
  });

  it("is our mailer only when it signed it just now", () => {
    const now = new Date("2026-09-08T12:00:00Z");
    const body = '{"event_name":["hardbounce"]}';
    const digest = createHmac("sha256", "key").update(body).digest("base64");
    const signature = `ts=${now.getTime()};s=${encodeURIComponent(digest)};s-algorithm=HmacSHA256`;
    const later = new Date(now.getTime() + 600_000);

    expect(isFromMailer({ body, key: "key", now, signature })).toBe(true);
    expect(isFromMailer({ body, key: "key", now: later, signature })).toBe(false);
    expect(isFromMailer({ body: "{}", key: "key", now, signature })).toBe(false);
    expect(isFromMailer({ body, key: "key", now, signature: null })).toBe(false);
  });
});

describe("what they tell us", () => {
  it("a mailbox nobody has, one that's full, and a person who calls it spam", () => {
    const results = ["hardbounce", "softbounce", "feedback_loop", "email_open"].map((name) =>
      readEmailEvents({
        event_message: [{ email_info: { client_reference: "copy.try" } }],
        event_name: [name],
      }).map((event) => event.kind === "report" && event.result),
    );

    expect(results).toStrictEqual([
      ["gone"],
      ["returned"],
      ["stopped"],
      // A mail app's own fetch isn't a person reading.
      [],
    ]);
  });

  it("an answer by text, and one that says stop in Twilio's own way", () => {
    const from = { Body: "Para", From: "+15125550142", MessageSid: "SM1" };

    expect(readTwilioEvent({ form: from, reference: null })).toMatchObject({
      channel: "text",
      id: "SM1",
      kind: "reply",
      stops: false,
      words: "Para",
    });

    expect(
      readTwilioEvent({ form: { ...from, OptOutType: "STOP" }, reference: null }),
    ).toMatchObject({ stops: true });

    expect(
      readTwilioEvent({ form: { MessageStatus: "undelivered" }, reference: "copy.try" }),
    ).toStrictEqual({ kind: "report", reference: "copy.try", result: "returned" });
  });

  it("a tap, a voice and a read on WhatsApp, and nothing from someone without a phone", () => {
    const value = {
      messages: [
        { button: { payload: `${LINK}:sick`, text: "Sick" }, from: "15125550142", id: "wamid.2" },
        {
          audio: { id: "media-1" },
          context: { id: "wamid.1" },
          from: "15125550142",
          id: "wamid.3",
        },
        { id: "wamid.4", text: { body: "Hello" } },
      ],
      statuses: [
        { biz_opaque_callback_data: "copy.try", recipient_id: "15125550142", status: "read" },
        { status: "delivered" },
      ],
    };

    expect(readWhatsAppEvents({ entry: [{ changes: [{ value }] }] })).toMatchObject([
      { kind: "report", phone: "+15125550142", reference: "copy.try", result: "read" },
      { choice: `${LINK}:sick`, from: "+15125550142", id: "wamid.2", kind: "reply" },
      { choice: null, quotes: "wamid.1", voice: "media-1" },
    ]);

    expect(readWhatsAppEvents({ anything: "else" })).toStrictEqual([]);
  });
});
