import { randomUUID } from "node:crypto";
import { del } from "@vercel/blob";
import { type TeamsProof, prisma } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { certificateOf, sheetOf } from "../_test-utils/files-of";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { endStay } from "../people/stays";
import { closeLastDays } from "../today/company-day";
import { sentSchema } from "./_utils/sent-certificate";
import { removeForgottenFiles } from "./forgotten-files";

const NOW = new Date();
const TODAY = toUTCMidnight(NOW);
const daysAgo = (days: number) => new Date(TODAY.getTime() - days * MS_PER_DAY);

const YESTERDAY = daysAgo(1);
const TOMORROW = daysAgo(-1);

const TITLE = "Heights, long ago";
const SAID = { doneOn: "2025-10-04", givenBy: null, title: "First aid", validUntil: null };

describe("how long a proof is kept", () => {
  let world: TeamsWorld;

  beforeEach(async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
    world = await makeTeamsWorld();

    await Promise.all([leave("former", daysAgo(60)), leave("noah", daysAgo(7))]);
  });

  const leave = (persona: Persona, day: Date) => {
    const { db, people } = world;
    const { id: personId } = people[persona];

    return Promise.all([
      db.teamsPerson.updateMany({ data: { leftOn: day }, where: { id: personId } }),
      db.teamsStay.updateMany({ data: { toDay: day }, where: { personId } }),
    ]);
  };

  const prove = async (persona: Persona, attrs: Partial<TeamsProof> = {}) => {
    const { lawFields: _, signature: __, ...data } = { lawFields: null, signature: null, ...attrs };

    const { id } = await world.db.teamsProof.create({
      data: {
        code: randomUUID(),
        doneOn: new Date("2020-03-20"),
        personId: world.people[persona].id,
        personName: "As it was",
        source: "here",
        title: TITLE,
        ...data,
      },
    });

    return id;
  };

  const readKept = async (now = NOW) => {
    await closeLastDays({ now, organizationId: world.organizationId });

    const kept = await world.db.teamsProof.findMany({
      select: { id: true },
      where: { title: TITLE },
    });

    return new Set(kept.map(({ id }) => id));
  };

  it("is its law's to say, to the day, whoever left, and one no law asks for goes with its person", async () => {
    const asked = [
      await prove("former", { keepUntil: TOMORROW }),
      await prove("former", { keepUntil: TODAY, validUntil: YESTERDAY }),
      await prove("nina", { keepUntil: TODAY, validUntil: YESTERDAY }),
    ];

    const here = [
      await prove("nina"),
      await prove("noah"),
      // The law let go of the paper, and she's still trained: without it nobody could tell.
      await prove("nina", { keepUntil: YESTERDAY }),
      await prove("nina", { keepUntil: YESTERDAY, validUntil: TOMORROW }),
    ];

    await prove("former");
    await prove("former", { keepUntil: YESTERDAY, validUntil: TOMORROW });
    await prove("nina", { keepUntil: YESTERDAY, validUntil: YESTERDAY });

    await expect(readKept()).resolves.toStrictEqual(new Set([...asked, ...here]));
    await expect(readKept()).resolves.toStrictEqual(new Set([...asked, ...here]));
  });

  it("lasts while a law may still ask for it, for all the company never said, and goes once it said no", async () => {
    const { db } = world;
    const say = (data: object) => db.teamsCompany.updateMany({ data, where: {} });
    const doneOn = daysAgo(400);

    await say({ city: null, region: "IL", work: [] });

    const chicago = await prove("former", { cardId: "us-harassment-illinois", doneOn });
    const clinic = await prove("former", { cardId: "us-health-privacy", doneOn });
    // Its card isn't ours anymore, so nobody can tell what it asks.
    const unknown = await prove("former", { cardId: "us-not-a-card", doneOn });

    await prove("former", { cardId: "us-harassment-illinois", doneOn: daysAgo(6 * 366) });

    await expect(readKept()).resolves.toStrictEqual(new Set([chicago, clinic, unknown]));

    await say({ city: "Springfield", work: ["healthCare"] });

    await db.teamsPerson.updateMany({
      data: { place: "Chicago store" },
      where: { id: world.people.former.id },
    });

    await expect(readKept()).resolves.toStrictEqual(new Set([chicago, clinic, unknown]));

    await say({ work: ["forklifts"] });
    await db.teamsPerson.updateMany({ data: { place: null }, where: {} });

    await expect(readKept()).resolves.toStrictEqual(new Set([unknown]));
  });

  it("waits 30 days from when they were taken out, however long ago their last day is said to be", async () => {
    const { db, organizationId, people } = world;
    const { id: personId, userId } = people.nina;
    const countRuns = () => db.practiceRun.count({ where: { userId } });
    const proof = await prove("nina");
    await db.practiceRun.create({ data: { channel: "chat", page: {}, userId } });
    const before = await countRuns();

    await prisma.$transaction((tx) =>
      endStay(tx, { now: NOW, organizationId, personId, saidLate: daysAgo(40) }),
    );

    await expect(readKept(daysAgo(-1))).resolves.toStrictEqual(new Set([proof]));
    await expect(countRuns()).resolves.toBe(before);

    await expect(readKept(daysAgo(-32))).resolves.toStrictEqual(new Set());
    await expect(countRuns()).resolves.toBe(0);
  });

  it("goes with its photo when they sent it and left before anybody answered", async () => {
    const { db, organizationId, people, sentCertificateId, waitingCertificateId } = world;
    const ids = [sentCertificateId, waitingCertificateId];
    const where = { id: { in: ids } };
    const url = certificateOf({ organizationId, personId: people.nina.id });

    const ninas = await db.teamsImport.create({
      data: {
        kind: "proofs",
        rows: { file: url, kind: "certificate", personId: people.nina.id, said: SAID },
      },
    });

    const sent = await db.teamsImport.findMany({ where });

    // Noah left a week ago, and may be brought back.
    await readKept();
    await removeForgottenFiles(organizationId);

    expect(vi.mocked(del)).not.toHaveBeenCalled();
    await expect(db.teamsImport.count({ where })).resolves.toBe(2);

    await leave("noah", daysAgo(32));
    await readKept();

    await expect(db.teamsImport.count({ where })).resolves.toBe(0);
    await expect(db.teamsImport.count({ where: { id: ninas.id } })).resolves.toBe(1);

    await removeForgottenFiles(organizationId);

    const gone = vi.mocked(del).mock.calls.flatMap(([files]) => files);

    expect(gone).toStrictEqual(
      expect.arrayContaining(sent.map(({ rows }) => sentSchema.parse(rows).file)),
    );

    expect(gone).not.toContain(url);
  });

  it("stays with somebody who left and works there again, on the list twice", async () => {
    const { db, people } = world;
    const old = await prove("former");

    await db.teamsPerson.create({
      data: { approvedAt: NOW, name: "Paula Reyes", userId: people.former.userId },
    });

    await expect(readKept()).resolves.toStrictEqual(new Set([old]));
  });

  it("goes with every record it took the place of, and never lets a wrong one stand again", async () => {
    const over = { keepUntil: YESTERDAY, validUntil: YESTERDAY };
    const wrong = await prove("nina", { ...over, validUntil: TOMORROW });
    const middle = await prove("nina", { ...over, correctsId: wrong });
    await prove("nina", { ...over, correctsId: middle });

    const first = await prove("nina", over);
    const now = await prove("nina", { correctsId: first, keepUntil: TOMORROW });

    await expect(readKept()).resolves.toStrictEqual(new Set([first, now]));
  });

  it("goes for good when its photo can't go yet, which goes the next morning and never twice", async () => {
    const { db, organizationId } = world;
    const fileUrl = sheetOf(organizationId);
    const old = await prove("nina", { fileUrl, keepUntil: YESTERDAY, validUntil: YESTERDAY });
    vi.mocked(del).mockRejectedValueOnce(new Error("The store is down"));

    await readKept();

    await expect(removeForgottenFiles(organizationId)).rejects.toThrow("The store is down");
    await expect(db.teamsProof.count({ where: { id: old } })).resolves.toBe(0);

    vi.mocked(del).mockClear();
    await removeForgottenFiles(organizationId);
    await removeForgottenFiles(organizationId);

    expect(vi.mocked(del).mock.calls.map(([files]) => files)).toStrictEqual([[fileUrl]]);
  });

  it("takes the photo of a sheet with the last record that stands on it, and what they had signed", async () => {
    const { db, organizationId, refunds } = world;
    const [shared, alone] = [sheetOf(organizationId), sheetOf(organizationId)];
    const workId = refunds.workOf("nina");
    const over = { keepUntil: YESTERDAY, validUntil: YESTERDAY };

    await db.teamsWork.updateMany({
      data: { doneOn: NOW, signature: { sheet: { cameOn: toIsoDay(NOW), fileUrl: alone } } },
      where: { id: workId },
    });

    await prove("nina", { ...over, fileUrl: alone, workId });
    await prove("nina", { ...over, fileUrl: shared });
    await prove("marcus", { fileUrl: shared, keepUntil: TOMORROW });
    await readKept();

    // Not before its record is gone for good.
    expect(vi.mocked(del)).not.toHaveBeenCalled();

    await removeForgottenFiles(organizationId);

    expect(vi.mocked(del).mock.calls.map(([files]) => files)).toStrictEqual([[alone]]);

    await expect(prisma.teamsWork.findUnique({ where: { id: workId } })).resolves.toMatchObject({
      doneOn: toUTCMidnight(NOW),
      signature: null,
    });
  });
});
