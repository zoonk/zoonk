import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendTeamMessagesStep } from "./team-message-steps";

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
type Values = Record<string, number | string>;
type Extracted = string | { message: string; values?: Values };

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
// The extractor turns `t("…")` into catalog lookups only in a Next build; tests format the English.
vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");

  return {
    getExtracted: async () => (input: Extracted) => {
      const { message, values } = typeof input === "string" ? { message: input } : input;
      return createTranslator({ locale: "en", messages: { message } })("message", values);
    },
  };
});

/** A Wednesday, 10:00 in New York. */
const WORKING = new Date("2026-06-03T14:00:00Z");

async function inviteNoah() {
  const { id: organizationId } = await organizationFixture({
    kind: "teams",
    name: "Finch Home",
    slug: `teams-${randomUUID()}`,
  });

  await db
    .insert(tables.teamsCompanies)
    .values({
      address: `finch-${randomUUID()}`,
      country: "US",
      languages: ["en"],
      organizationId,
      timeZone: "America/New_York",
    });

  const [maya, noah] = await db
    .insert(tables.teamsPeople)
    .values(
      ["Maya Torres", "Noah Fischer"].map((name) => ({
        approvedAt: WORKING,
        email: `${name.split(" ")[0]?.toLowerCase()}-${randomUUID()}@finchhome.com`,
        name,
        organizationId,
      })),
    )
    .returning();

  return db
    .insert(tables.teamsMessages)
    .values({
      about: maya?.id ?? "",
      day: new Date("2026-06-03"),
      kind: "invite",
      notBefore: WORKING,
      organizationId,
      personId: noah?.id ?? "",
    })
    .returning()
    .then(foundRow);
}

describe(sendTeamMessagesStep, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(WORKING);
    vi.stubEnv("MAILER_API_KEY", "zeptomail-key");
    vi.stubEnv("TEAMS_APP_URL", "https://teams.zoonk.com");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("sends an invitation once, and tries again later what the mail service refused", async () => {
    const { id } = await inviteNoah();
    const mail = vi.spyOn(globalThis, "fetch");

    mail.mockResolvedValueOnce(new Response("busy", { status: 429 }));

    await expect(sendTeamMessagesStep([id])).resolves.toBe(0);

    mail.mockImplementation(async () => Response.json({ ok: true }));
    vi.setSystemTime(new Date("2026-06-03T14:20:00Z"));

    const runs = await Promise.all([sendTeamMessagesStep([id]), sendTeamMessagesStep([id])]);

    expect(runs.reduce((total, sent) => total + sent, 0)).toBe(1);

    const body = mail.mock.calls.at(-1)?.[1]?.body;

    expect(JSON.parse(typeof body === "string" ? body : "")).toMatchObject({
      subject: "Your training at Finch Home",
      textbody: expect.stringMatching(
        /^Hi, Noah\n\nIf you have a question, ask Maya Torres\.\n\nOpen it: https:\/\/teams\.zoonk\.com\/i\/[\w-]{43}\n\nFrom Maya Torres, for Noah Fischer\./u,
      ),
    });
  });

  it("waits before it sends again what the mail service never answered about, under the same name", async () => {
    const { id } = await inviteNoah();
    const mail = vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("socket hang up"));
    mail.mockImplementation(async () => Response.json({ ok: true }));

    await expect(sendTeamMessagesStep([id])).resolves.toBe(0);

    vi.setSystemTime(new Date("2026-06-03T14:20:00Z"));

    await expect(sendTeamMessagesStep([id])).resolves.toBe(0);

    vi.setSystemTime(new Date("2026-06-03T14:35:00Z"));

    await expect(sendTeamMessagesStep([id])).resolves.toBe(1);

    const references = mail.mock.calls.map(([, sent]) => {
      const body: unknown = JSON.parse(typeof sent?.body === "string" ? sent.body : "{}");
      return body;
    });

    expect(references).toMatchObject([{ client_reference: id }, { client_reference: id }]);
  });
});
