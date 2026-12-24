import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { findLawCard } from "../requirements";
import { listDueLawPages, listLawChanges, saveLawPage, settleLawChange } from "./law-pages";

vi.mock("../../users/get-session", () => ({ getSession: vi.fn() }));

const url = findLawCard("us-harassment-new-york")?.texts[0]?.url ?? "";
const START = new Date("2026-12-01T06:00:00Z");
const after = (days: number) => new Date(START.getTime() + days * MS_PER_DAY);

async function findChange(now: Date) {
  const result = await listLawChanges({ now });
  return result.status === "ready" ? result.changes.find((change) => change.url === url) : null;
}

async function signInStaff() {
  const staff = await userFixture({ role: "admin" });
  await signInAs(staff);
}

describe("an official page our courses stand on", () => {
  beforeEach(async () => {
    await prisma.lawText.deleteMany();
  });

  it("is read once a week, and waits for staff from the day it says something else", async () => {
    await signInStaff();

    await expect(listDueLawPages({ now: START })).resolves.toContain(url);

    await saveLawPage({ now: START, url, words: "Train every year.\nKeep records." });

    await expect(listDueLawPages({ now: after(6) })).resolves.not.toContain(url);
    await expect(listDueLawPages({ now: after(7) })).resolves.toContain(url);

    await saveLawPage({ now: after(7), url, words: "Train every year.\nKeep records." });

    await expect(findChange(after(7))).resolves.toBeUndefined();

    await saveLawPage({ now: after(14), url, words: "Train twice a year.\nKeep records." });
    await saveLawPage({ now: after(21), url, words: null });

    const change = await findChange(after(21));

    expect(change).toMatchObject({
      changedAt: after(14),
      lines: ["- Train every year.", "+ Train twice a year."],
      name: "Labor Law 201-g",
    });

    // It changed again after they opened it, so what they read isn't settled.

    await saveLawPage({ now: after(28), url, words: "Train every month.\nKeep records." });
    const settle = (hash: string | null) => settleLawChange({ hash, now: after(28), url });

    await expect(settle(change?.hash ?? null)).resolves.toStrictEqual({ status: "changedAgain" });

    const latest = await findChange(after(28));

    await expect(settle(latest?.hash ?? null)).resolves.toStrictEqual({ status: "settled" });
    await expect(findChange(after(28))).resolves.toBeUndefined();

    await saveLawPage({ now: after(35), url, words: "Train every month.\nKeep records." });

    await expect(findChange(after(35))).resolves.toBeUndefined();
  });

  it("that answered and stopped is opened by a person, and never counts as changed or as the same", async () => {
    await signInStaff();
    const law = "Train every year.\nKeep records of who came. ".repeat(20);
    await saveLawPage({ now: START, url, words: law });

    // Two weeks of no answer, then a short page in its place that nobody has seen before.
    for (const [week, words] of [
      null,
      null,
      "Bitte bestätigen Sie, dass Sie kein Roboter sind.",
    ].entries()) {
      // oxlint-disable-next-line no-await-in-loop -- Weeks come one after another.
      await saveLawPage({ now: after((week + 1) * 7), url, words });
    }

    await expect(findChange(after(22))).resolves.toMatchObject({
      changedAt: null,
      lines: null,
      readOn: START,
    });

    await expect(prisma.lawText.findUniqueOrThrow({ where: { url } })).resolves.toMatchObject({
      changedWords: null,
      readAt: START,
      words: law,
    });

    await settleLawChange({ hash: null, now: after(22), url });

    // From here on it's one only a person reads, so staff aren't asked again in three weeks.
    for (const week of [4, 5, 6]) {
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await saveLawPage({ now: after(week * 7), url, words: null });
    }

    await expect(findChange(after(43))).resolves.toBeUndefined();
  });

  it("is opened by a person every three months when it only answers to one", async () => {
    await signInStaff();

    for (const week of [0, 1, 2]) {
      // oxlint-disable-next-line no-await-in-loop -- Weeks come one after another.
      await saveLawPage({ now: after(week * 7), url, words: null });
    }

    await expect(findChange(after(30))).resolves.toBeUndefined();
    await expect(findChange(after(120))).resolves.toMatchObject({ changedAt: null, lines: null });

    await settleLawChange({ hash: null, now: after(120), url });

    await expect(findChange(after(150))).resolves.toBeUndefined();
  });

  it("is settled by our staff alone", async () => {
    await signInAs(await userFixture());
    await saveLawPage({ now: START, url, words: null });

    await expect(listLawChanges({ now: START })).resolves.toStrictEqual({ status: "forbidden" });

    await expect(settleLawChange({ hash: null, now: START, url })).resolves.toStrictEqual({
      status: "forbidden",
    });
  });
});
