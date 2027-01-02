import { randomUUID } from "node:crypto";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { findLawCard } from "../../requirements/requirements";
import { findLawText } from "../../requirements/rules";
import { ask, get } from "../_test-utils/ask-teams";
import { sheetOf } from "../_test-utils/files-of";
import { makeGermanWorld } from "../_test-utils/german-world";
import { readInspected } from "../_test-utils/read-records";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { listEveryProof } from "../data/take-out";
import { endStay } from "../people/stays";
import { readRequired } from "../required/read-required";
import { addSignedSheet, recordTaught } from "../required/record-taught";
import { listEverythingGiven } from "../results/files";
import { listRenewalLots, renew } from "../today/company-day";
import { correctProof } from "./correct-proof";
import {
  listInspectorLinks,
  makeInspectorLink,
  openInspectorLink,
  readInspectorFile,
  readInspectorLink,
  readInspectorVisit,
  stopInspectorLink,
} from "./inspector";
import { readCertificate } from "./read-certificate";

/** Nobody types the day they signed, so nothing says one. */
const PAPER = { how: "paper", on: null };

/** copied-on-purpose: this law's course has whoever leads it, which the class of `sign-in.test.ts` goes without. */
async function makeTrained(...personas: readonly Persona[]) {
  const world = await makeTeamsWorld();
  await world.db.update(tables.teamsCompanies).set({ country: "BR", region: null });

  const { id: trainingId } = foundRow(
    await world.db
      .insert(tables.teamsTrainings)
      .values({
        cardId: "br-heights",
        companyFacts: { technicalLead: { name: "Rui Prado", qualification: "Safety engineer" } },
        state: "ready",
        title: "Trabalho em altura",
      })
      .returning(),
  );

  await get(world, {
    capability: recordTaught,
    sent: {
      at: "Curitiba",
      by: "Sam Okafor",
      day: "2026-04-07",
      personIds: personas.map((persona) => world.people[persona].id),
      sheet: sheetOf(world.organizationId),
      trainingId,
    },
  });

  const proofOf = (persona: Persona) =>
    world.db.query.teamsProofs
      .findFirst({ where: { correctedBy: false, personId: world.people[persona].id, trainingId } })
      .then(foundRow);

  return { proofOf, trainingId, world };
}

function readToken(path: string): string {
  return path.split("/").at(-1) ?? "";
}

function openAll(links: readonly { path: string }[]) {
  return Promise.all(
    links.map(async ({ path }) => {
      const token = readToken(path);
      const visit = await openInspectorLink({ name: "Ana Rocha", token });
      return () => readInspectorVisit({ token, visitId: visit?.visitId ?? "" });
    }),
  );
}

describe("a proof", () => {
  it("stays when the person it names is taken off the company’s list for good", async () => {
    const { proofOf, world } = await makeTrained("carla");
    const { code, id } = await proofOf("carla");

    await db.delete(tables.teamsPeople).where(eq(tables.teamsPeople.id, world.people.carla.id));

    await expect(world.db.$count(tables.teamsProofs, eq(tables.teamsProofs.id, id))).resolves.toBe(
      1,
    );

    await expect(readCertificate(code)).resolves.toMatchObject({ name: "Carla Mendes" });
  });

  it("can’t be changed or deleted before its day, whatever asks the database", async () => {
    const { db: client, people } = await makeTeamsWorld();

    const keep = (keepUntil: Date) =>
      client
        .insert(tables.teamsProofs)
        .values({
          code: randomUUID(),
          doneOn: new Date("2020-03-20"),
          keepUntil,
          personId: people.carla.id,
          personName: "Carla Mendes",
          source: "inPerson",
          title: "Heights",
        })
        .returning()
        .then(foundRow);

    const [kept, over] = [
      await keep(new Date(Date.now() + MS_PER_DAY)),
      await keep(new Date("2025-03-20")),
    ];

    const where = { id: kept.id } satisfies Filter<"teamsProofs">;

    const answers = await Promise.allSettled([
      db
        .update(tables.teamsProofs)
        .set({ personName: "Somebody else" })
        .where(matching.teamsProofs(where))
        .returning()
        .then(foundRow),
      db.delete(tables.teamsProofs).where(matching.teamsProofs(where)).returning().then(foundRow),
      db
        .delete(tables.teamsProofs)
        .where(eq(tables.teamsProofs.id, over.id))
        .returning()
        .then(foundRow),
    ]);

    expect(answers.map(({ status }) => status)).toStrictEqual([
      "rejected",
      "rejected",
      "fulfilled",
    ]);

    await expect(client.query.teamsProofs.findFirst({ where })).resolves.toMatchObject({
      personName: "Carla Mendes",
    });
  });

  it("is corrected by a new one that says why, once, and never the day we measured", async () => {
    const { proofOf, trainingId, world } = await makeTrained("carla");
    const proof = await proofOf("carla");

    const correct = (sent: Record<string, unknown>) =>
      ask(world, { capability: correctProof, sent: { proofId: proof.id, ...sent } });

    const sent = { changes: { personName: "Carla M. Mendes" }, why: "Her whole name" };
    const answers = await Promise.all([correct(sent), correct(sent)]);
    const first = answers.find(({ status }) => status === "ready");

    expect(answers.filter((answer) => answer !== first)).toStrictEqual([
      { reason: "alreadyCorrected", status: "refused" },
    ]);

    const file = await get(world, {
      capability: readInspectorFile,
      sent: { shown: { trainingIds: [trainingId] } },
    });

    expect(file.trainings[0]?.records).toMatchObject([
      {
        corrected: "Her whole name",
        name: "Carla M. Mendes",
        signed: PAPER,
        source: "inPerson",
        taught: { at: "Curitiba", by: "Sam Okafor", on: "2026-04-07" },
      },
    ]);

    const [old, now] = await Promise.all([
      readCertificate(proof.code),
      readCertificate(first?.status === "ready" ? first.data.code : ""),
    ]);

    expect(old).toMatchObject({ isCurrent: false, name: "Carla Mendes", replacedBy: now?.code });
    expect(now).toMatchObject({ isCurrent: true, name: "Carla M. Mendes", replacedBy: null });

    const here = foundRow(
      await world.db
        .insert(tables.teamsProofs)
        .values({
          code: "HERE00000000",
          doneOn: new Date("2026-04-07"),
          personId: world.people.nina.id,
          personName: "Nina Park",
          source: "here",
          title: "Harassment at work",
        })
        .returning(),
    );

    await expect(
      correct({ changes: { doneOn: "2025-01-01" }, proofId: here.id, why: "Earlier" }),
    ).resolves.toStrictEqual({ reason: "notYours", status: "refused" });
  });

  it("whose day was told wrong is good, and comes around again, from the right one", async () => {
    vi.useFakeTimers({ now: new Date("2026-06-01T15:00:00.000Z"), toFake: ["Date"] });
    onTestFinished(() => void vi.useRealTimers());

    const { proofOf, trainingId, world } = await makeTrained("carla");
    const { id, validUntil } = await proofOf("carla");

    expect(validUntil).not.toStrictEqual(new Date("2026-02-10"));

    await get(world, {
      capability: correctProof,
      sent: { changes: { taughtOn: "2024-02-10" }, proofId: id, why: "It was in February 2024" },
    });

    await expect(proofOf("carla")).resolves.toMatchObject({
      doneOn: new Date("2024-02-10"),
      startedOn: new Date("2024-02-10"),
      taughtOn: new Date("2024-02-10"),
      validUntil: new Date("2026-02-10"),
    });

    const readTable = async () => {
      const given = await get(world, { capability: listEverythingGiven });

      return given.flatMap(({ doneOn, name, startedOn, title }) =>
        name === "Carla Mendes" && title === "Trabalho em altura" && doneOn
          ? [{ doneOn, startedOn }]
          : [],
      );
    };

    await expect(readTable()).resolves.toStrictEqual([
      { doneOn: new Date("2024-02-10"), startedOn: new Date("2024-02-10") },
    ]);

    const countOpen = () =>
      world.db.$count(
        tables.teamsWorks,
        matching.teamsWorks({
          doneOn: { isNull: true },
          personId: world.people.carla.id,
          trainingId,
        }),
      );

    await expect(countOpen()).resolves.toBe(1);

    const { id: early } = await proofOf("carla");

    await get(world, {
      capability: correctProof,
      sent: { changes: { taughtOn: "2026-05-10" }, proofId: early, why: "It was this May" },
    });

    // Good for two years again, so nobody asks for it before then.
    await expect(countOpen()).resolves.toBe(0);

    await expect(readTable()).resolves.toStrictEqual([
      { doneOn: new Date("2026-05-10"), startedOn: new Date("2026-05-10") },
    ]);
  });

  it("of lessons here and a day in a room is right again when that day was typed wrong", async () => {
    const world = await makeTeamsWorld();
    const { db: client, people, refunds } = world;
    const workId = refunds.workOf("nina");

    const [work] = await client
      .update(tables.teamsWorks)
      .set({ doneOn: new Date("2026-04-20"), taughtOn: new Date("2026-04-20") })
      .where(eq(tables.teamsWorks.id, workId))
      .returning();

    await client
      .insert(tables.teamsOwnParts)
      .values({
        doneAt: new Date("2026-04-12T15:00:00Z"),
        language: "en",
        lessonId: randomUUID(),
        lessonVersion: 1,
        position: 0,
        trainingId: refunds.trainingId,
        userId: people.nina.userId,
        workId,
      });

    const { id: proofId } = foundRow(
      await client
        .insert(tables.teamsProofs)
        .values({
          code: "BOTHPARTS000",
          doneOn: new Date("2026-04-20"),
          personId: people.nina.id,
          personName: "Nina Park",
          source: "here",
          startedOn: new Date("2026-04-10"),
          taughtOn: work?.taughtOn,
          title: "First aid",
          trainingId: refunds.trainingId,
          workId,
        })
        .returning(),
    );

    const correct = (changes: object) =>
      ask(world, { capability: correctProof, sent: { changes, proofId, why: "Typed wrong" } });

    await expect(correct({ doneOn: "2026-04-02" })).resolves.toMatchObject({ reason: "notYours" });
    await expect(correct({ taughtOn: "2026-04-02" })).resolves.toMatchObject({ status: "ready" });

    const days = {
      doneOn: new Date("2026-04-12"),
      startedOn: new Date("2026-04-10"),
      taughtOn: new Date("2026-04-02"),
    };

    await expect(
      client.query.teamsProofs.findFirst({ where: { correctsId: proofId } }),
    ).resolves.toMatchObject(days);

    await expect(
      client.query.teamsWorks.findFirst({ where: { id: workId } }),
    ).resolves.toMatchObject(days);
  });

  it("opens by its code as people type it, with what its law wants and nothing of how they signed in", async () => {
    const { proofOf } = await makeTrained("carla");
    const { code } = await proofOf("carla");
    const typed = `${code.slice(0, 4)}-${code.slice(4, 8)} ${code.slice(8)}`.toLowerCase();
    const certificate = await readCertificate(typed);

    expect(certificate).toMatchObject({
      company: { name: "Finch Home" },
      fields: [
        "date",
        "hours",
        "place",
        "instructors",
        "instructorQualifications",
        "primaryLanguage",
      ],
      isCurrent: true,
      isOnPaper: true,
      name: "Carla Mendes",
      taught: { at: "Curitiba", by: "Sam Okafor" },
      technicalLead: { name: "Rui Prado", qualification: "Safety engineer" },
    });

    expect(certificate?.topics).toHaveLength(3);

    // A name of the company's own is on it as it was, whoever reads it.
    await expect(readCertificate(code, "en")).resolves.toMatchObject({ title: certificate?.title });
    expect(JSON.stringify(certificate)).not.toMatch(/signedIn|personId|fileUrl/u);

    await expect(readCertificate("0000-0000-0000")).resolves.toBeNull();
  });
});

type Trained = Awaited<ReturnType<typeof makeTrained>>;

async function renewCarla({ trainingId, world }: Trained) {
  vi.setSystemTime(new Date("2028-03-10T15:00:00.000Z"));
  const { organizationId, people } = world;
  await renew({ now: new Date(), organizationId, personIds: [people.carla.id] });
  const where = { personId: people.carla.id, trainingId } satisfies Filter<"teamsProofs">;

  return {
    countProofs: () => world.db.$count(tables.teamsProofs, matching.teamsProofs(where)),
    findOpen: () =>
      world.db.query.teamsWorks.findMany({ where: { ...where, doneOn: { isNull: true } } }),
  };
}

function recordAgain(
  { trainingId, world }: Trained,
  { day = "2026-04-07", personas }: { day?: string; personas: Persona[] },
) {
  return get(world, {
    capability: recordTaught,
    sent: {
      at: "Curitiba",
      by: "Sam Okafor",
      day,
      personIds: personas.map((persona) => world.people[persona].id),
      sheet: sheetOf(world.organizationId),
      trainingId,
    },
  });
}

describe("every paper of a training", () => {
  it("names the law of where the company is and what it asks there, and nobody else's", async () => {
    const { trainingId, world } = await makeGermanWorld();

    await get(world, {
      capability: recordTaught,
      sent: {
        at: "Werkstatt",
        by: "Jürgen Albrecht",
        day: "2026-04-07",
        personIds: [world.people.carla.id],
        trainingId,
      },
    });

    const { code } = foundRow(
      await world.db.query.teamsProofs.findFirst({ where: { trainingId } }),
    );

    const [page, certificate, file, { proofs }] = await Promise.all([
      get(world, { capability: readRequired, sent: { trainingId } }),
      readCertificate(code),
      get(world, { capability: readInspectorFile, sent: { shown: { trainingIds: [trainingId] } } }),
      get(world, { capability: listEveryProof, sent: { personId: world.people.carla.id } }),
    ]);

    const card = foundRow(findLawCard("eu-job-safety"));
    const asked = card.asks.filter(({ by, id }) => by !== "company" && page.askIds.includes(id));
    const law = page.rules && findLawText(card, page.rules);

    expect(law?.name).toBe("ArbSchG");
    expect(certificate?.law).toBe("ArbSchG");
    expect(file.trainings.map((training) => training.law?.name)).toStrictEqual(["ArbSchG"]);
    expect(proofs.flatMap((proof) => proof.law ?? [])).toStrictEqual(["ArbSchG"]);

    const taught = (certificate?.topics ?? []).map(({ en }) => en);
    const mayBe = new Set(asked.map(({ words }) => words.en));

    expect(taught.length).toBeGreaterThan(0);
    expect(taught.filter((words) => !words || !mayBe.has(words))).toStrictEqual([]);
  });
});

describe("a class recorded again", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-04-08T15:00:00.000Z"), toFake: ["Date"] });
  });

  it("leaves out whoever has it already, and is there for whoever is new or waited for the sheet", async () => {
    const trained = await makeTrained("carla");
    const { proofOf, trainingId, world } = trained;

    await get(world, {
      capability: recordTaught,
      sent: {
        at: "Curitiba",
        by: "Sam Okafor",
        day: "2026-04-07",
        personIds: [world.people.elena.id],
        trainingId,
      },
    });

    const { countProofs, findOpen } = await renewCarla(trained);
    const [renewal] = await findOpen();

    expect(renewal).toMatchObject({ dueOn: new Date("2028-04-07") });

    await expect(
      recordAgain(trained, { personas: ["carla", "elena", "marcus"] }),
    ).resolves.toStrictEqual({ began: [], done: 2, left: [] });

    await expect(countProofs()).resolves.toBe(1);
    await expect(findOpen()).resolves.toStrictEqual([renewal]);

    await expect(Promise.all([proofOf("elena"), proofOf("marcus")])).resolves.toMatchObject([
      { doneOn: new Date("2026-04-07") },
      { doneOn: new Date("2026-04-07") },
    ]);
  });

  it("from before the one they have is one more record, and never next time's", async () => {
    const trained = await makeTrained("carla");
    const { countProofs, findOpen } = await renewCarla(trained);

    await expect(
      recordAgain(trained, { day: "2024-04-02", personas: ["carla"] }),
    ).resolves.toStrictEqual({ began: [], done: 1, left: [] });

    await expect(countProofs()).resolves.toBe(2);
    await expect(findOpen()).resolves.toMatchObject([{ dueOn: new Date("2028-04-07") }]);
  });

  it("from before the one they have leaves out whoever began next time's, and says who", async () => {
    const trained = await makeTrained("carla");
    const { countProofs, findOpen } = await renewCarla(trained);
    const { carla } = trained.world.people;
    const [renewal] = await findOpen();
    const startedOn = new Date("2028-03-09");

    await trained.world.db
      .update(tables.teamsWorks)
      .set({ startedOn })
      .where(eq(tables.teamsWorks.id, foundRow(renewal).id));

    await expect(
      recordAgain(trained, { day: "2024-04-02", personas: ["carla", "elena"] }),
    ).resolves.toStrictEqual({ began: [carla.id], done: 1, left: [] });

    await expect(countProofs()).resolves.toBe(1);

    await expect(findOpen()).resolves.toMatchObject([
      { id: renewal?.id, startedOn, taughtOn: null },
    ]);
  });
});

describe("a sheet signed on paper", () => {
  it("says it was on paper, and never that the day its photo came is when they signed", async () => {
    vi.useFakeTimers({ now: new Date("2026-04-08T15:00:00.000Z"), toFake: ["Date"] });
    onTestFinished(() => void vi.useRealTimers());

    const { trainingId, world } = await makeTrained("elena");
    const { organizationId, people } = world;
    const personIds = [people.carla.id];

    await get(world, {
      capability: recordTaught,
      sent: { at: "Curitiba", by: "Sam Okafor", day: "2026-04-07", personIds, trainingId },
    });

    const { id: workId } = foundRow(
      await world.db.query.teamsWorks.findFirst({
        where: { doneOn: { isNull: true }, personId: people.carla.id, trainingId },
      }),
    );

    // Still May 20 where the company is.
    vi.setSystemTime(new Date("2026-05-21T02:30:00.000Z"));

    await get(world, {
      capability: addSignedSheet,
      sent: { sheet: sheetOf(organizationId), workIds: [workId] },
    });

    await expect(readInspected(world, trainingId)).resolves.toMatchObject([
      { doneOn: "2026-04-07", name: "Carla Mendes", sheetCameOn: "2026-05-20", signed: PAPER },
      { doneOn: "2026-04-07", name: "Elena Petrova", sheetCameOn: "2026-04-08", signed: PAPER },
    ]);
  });
});

describe("the next round of a law's course", () => {
  it.each([36, null])(
    "comes when its certificate ends, though the company gave it every %s months",
    async (everyMonths) => {
      vi.useFakeTimers({ now: new Date("2026-04-08T15:00:00.000Z"), toFake: ["Date"] });
      onTestFinished(() => void vi.useRealTimers());

      const { proofOf, trainingId, world } = await makeTrained("carla");
      const { organizationId, people } = world;
      const personIds = [people.carla.id];

      await world.db
        .update(tables.teamsAssignments)
        .set({ everyMonths })
        .where(eq(tables.teamsAssignments.trainingId, trainingId));

      await expect(proofOf("carla")).resolves.toMatchObject({ validUntil: new Date("2028-04-07") });

      const now = new Date("2028-03-10T15:00:00.000Z");
      vi.setSystemTime(now);

      await expect(listRenewalLots({ now, organizationId })).resolves.not.toStrictEqual([]);

      await renew({ now, organizationId, personIds });

      await expect(
        world.db.query.teamsWorks.findMany({ where: { doneOn: { isNull: true }, trainingId } }),
      ).resolves.toMatchObject([{ dueOn: new Date("2028-04-07"), personId: people.carla.id }]);
    },
  );
});

describe("an inspector's link", () => {
  let world: TeamsWorld;
  let trainingId: string;

  beforeAll(async () => {
    ({ trainingId, world } = await makeTrained("carla", "elena"));
  });

  const make = (company = world) =>
    get(company, {
      capability: makeInspectorLink,
      sent: { days: 7, shown: { trainingIds: company === world ? [trainingId] : [] } },
    });

  it("asks everybody who opens it who they are, shows only its file, and says who came", async () => {
    const link = await make();
    const token = readToken(link.path);

    await expect(readInspectorLink(token)).resolves.toStrictEqual({ company: "Finch Home" });
    await expect(openInspectorLink({ name: "  ", token })).resolves.toBeNull();

    const visits = [
      await openInspectorLink({ name: "Ana Rocha, inspector", token }),
      await openInspectorLink({ name: "Rui Costa", token }),
    ];

    const [visit] = visits;
    const file = await readInspectorVisit({ token, visitId: visit?.visitId ?? "" });

    expect(file).toMatchObject({
      company: "Finch Home",
      trainings: [
        { id: trainingId, records: [{ name: "Carla Mendes" }, { name: "Elena Petrova" }] },
      ],
    });

    const [listed] = await get(world, { capability: listInspectorLinks });

    expect(listed).toMatchObject({
      isOpen: true,
      openedBy: [{ name: "Rui Costa" }, { name: "Ana Rocha, inspector" }],
      shows: { from: null, team: null, training: "Trabalho em altura" },
    });
  });

  it("says of each one what it shows, so the right one is stopped", async () => {
    const shown = { from: "2026-01-01", groupId: world.groupId("Warehouse") };
    await get(world, { capability: makeInspectorLink, sent: { days: 7, shown } });

    const [listed] = await get(world, { capability: listInspectorLinks });

    expect(listed?.shows).toStrictEqual({ from: "2026-01-01", team: "Warehouse", training: null });
  });

  it("opens nothing with a made-up visit, another link’s, or another company’s", async () => {
    const other = await makeTeamsWorld();
    const [mine, theirs] = await Promise.all([make(), make(other)]);
    const token = readToken(mine.path);
    const elsewhere = readToken(theirs.path);
    const visit = await openInspectorLink({ name: "Ana Rocha", token: elsewhere });

    const answers = await Promise.all([
      readInspectorVisit({ token, visitId: visit?.visitId ?? "" }),
      readInspectorVisit({ token, visitId: crypto.randomUUID() }),
      readInspectorVisit({ token, visitId: "' OR 1=1" }),
      readInspectorVisit({ token: "nothing", visitId: visit?.visitId ?? "" }),
    ]);

    expect(answers).toStrictEqual([null, null, null, null]);
  });

  it("shows a record as it was corrected since, and says why", async () => {
    const { proofOf, trainingId: heights, world: company } = await makeTrained("carla");

    const link = await get(company, {
      capability: makeInspectorLink,
      sent: { days: 7, shown: { trainingIds: [heights] } },
    });

    const [[read], proof] = [await openAll([link]), await proofOf("carla")];

    await get(company, {
      capability: correctProof,
      sent: {
        changes: { personName: "Carla M. Mendes" },
        proofId: proof.id,
        why: "Her whole name",
      },
    });

    const file = await read?.();

    expect(file?.trainings.flatMap(({ records }) => records)).toMatchObject([
      { corrected: "Her whole name", name: "Carla M. Mendes" },
    ]);
  });

  it("closes when it’s stopped, when its day comes and when whoever made it stops running the company", async () => {
    const [stopped, ended, made] = await Promise.all([make(), make(), make()]);

    const reads = await openAll([stopped, ended, made]);
    const [readStopped, readEnded, readMade] = reads;

    await expect(Promise.all(reads.map((read) => read()))).resolves.not.toContain(null);

    await get(world, { capability: stopInspectorLink, sent: { linkId: stopped.id } });

    await expect(readStopped?.()).resolves.toBeNull();

    vi.useFakeTimers({ toFake: ["Date"] });

    try {
      vi.setSystemTime(ended.endsAt.getTime() + 1000);

      await expect(readEnded?.()).resolves.toBeNull();
      await expect(readInspectorLink(readToken(ended.path))).resolves.toBeNull();
    } finally {
      vi.useRealTimers();
    }

    await db.transaction((tx) =>
      endStay(tx, {
        now: new Date(),
        organizationId: world.organizationId,
        personId: world.people.maya.id,
      }),
    );

    await expect(readMade?.()).resolves.toBeNull();
  });
});
