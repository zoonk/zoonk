import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { beforeAll, describe, expect, it } from "vitest";
import { signedInAs } from "./_test-utils/sign-in";
import { runOwnCapability } from "./access/run-own-capability";
import { runTeamsCapability } from "./access/run-teams-capability";
import { TEAMS_CAPABILITIES, OWN_CAPABILITIES } from "./capabilities";
import { giveOneLot, listLotsToGive } from "./giving/give-to-all";
import { seedBigCompany } from "./seed/big-company";
import { finishWork } from "./work/finish-work";

const COMPANY = "oakmere-markets";
const userOf = async (email: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { email: `oakmere-${email}@zoonk.test` } })).id;
const rows: string[] = [];

async function time(label: string, act: () => Promise<unknown>, runs = 7) {
  try {
    const times: number[] = [];
    for (let i = 0; i < runs; i++) {
      const from = performance.now();
      const out = await act();
      times.push(performance.now() - from);
      if (i === 0) rows.push(`${label} -> ${JSON.stringify(out)?.slice(0, 160)}`);
    }
    times.sort((a, b) => a - b);
    const { statements } = await countDatabaseStatements(act);
    rows.push(
      `${label}: ${statements} statements, best ${times[0]?.toFixed(0)} ms, middle ${times[Math.floor(runs / 2)]?.toFixed(0)} ms`,
    );
  } catch (error) {
    rows.push(`${label} FAILED ${String(error).slice(0, 300)}`);
  }
}

describe("a company of five thousand", () => {
  beforeAll(async () => {
    const from = performance.now();
    await seedBigCompany(new Date());
    rows.push(`seed ${((performance.now() - from) / 1000).toFixed(0)} s`);
  }, 600_000);

  it("reads", async () => {
    const ray = await userOf("ray");
    const lena = await userOf("lena");
    const one = await userOf("4321");
    const lead = (name: string, sent: object = {}, who = ray) =>
      signedInAs(who, () =>
        runTeamsCapability({
          capability: TEAMS_CAPABILITIES.find((c) => c.name === name)!,
          company: COMPANY,
          sent,
        }),
      );
    const own = (name: string, sent: object = {}) =>
      signedInAs(one, () =>
        runOwnCapability({
          capability: OWN_CAPABILITIES.find((c) => c.name === name)!,
          company: COMPANY,
          sent,
        }),
      );
    const org = (await prisma.teamsCompany.findUniqueOrThrow({ where: { address: COMPANY } }))
      .organizationId;
    const training = await prisma.teamsTraining.findFirstOrThrow({
      where: { organizationId: org },
      orderBy: { createdAt: "asc" },
    });
    const person = await prisma.teamsPerson.findFirstOrThrow({
      where: { organizationId: org, email: "oakmere-4321@zoonk.test" },
    });
    await prisma.$executeRaw`ANALYZE`;
    await time("seeToday", () => own("seeToday"));
    await time("seeMyCourses", () => own("seeMyCourses"));
    await time("seeHome", () => lead("seeHome"));
    await time("listPeople", () => lead("listPeople"));
    await time("seeProgress", () => lead("seeProgress", { trainingId: training.id }));
    await time("listProgress", () => lead("listProgress", { trainingId: training.id }));
    await time("seePerson", () => lead("seePerson", { personId: person.id }));
    await time("seeResults", () => lead("seeResults"));
    await time("seeMyTeam", () => lead("seeMyTeam", {}, lena));
    await time("listTargets", () => lead("listTargets"));
    await time("previewGiving", () =>
      lead("previewGiving", {
        to: { kind: "everyone" },
        what: { kind: "training", trainingId: training.id },
      }),
    );
    await time("export", () => lead("listEverythingGiven"), 2);
    const fresh = await prisma.teamsTraining.create({
      data: { organizationId: org, state: "ready", title: "New one" },
    });
    const edition = await prisma.teamsEdition.findFirstOrThrow({ where: { organizationId: org } });
    await prisma.teamsEdition.update({ data: { trainingId: fresh.id }, where: { id: edition.id } });
    const from = performance.now();
    const given = await lead("give", {
      by: { day: "2099-01-08", kind: "day" },
      everyMonths: null,
      to: { kind: "everyone" },
      what: { kind: "training", trainingId: fresh.id },
      whoeverJoins: true,
    });
    rows.push(
      `give answers in ${(performance.now() - from).toFixed(0)} ms: ${JSON.stringify(given)}`,
    );
    const assignmentId = (given as { data: { assignmentId: string } }).data.assignmentId;
    let lots = 0;
    const lotTimes: number[] = [];
    for (const personIds of await listLotsToGive({ assignmentId, organizationId: org })) {
      const lot = performance.now();
      await giveOneLot({ assignmentId, organizationId: org, personIds });
      lotTimes.push(performance.now() - lot);
      lots++;
    }
    rows.push(
      `everyone has it after ${((performance.now() - from) / 1000).toFixed(1)} s, ${lots} lots, slowest ${Math.max(...lotTimes).toFixed(0)} ms, works ${await prisma.teamsWork.count({ where: { assignmentId } })}`,
    );
    const works = await prisma.teamsWork.findMany({
      select: { id: true },
      where: { assignmentId },
    });
    await prisma.teamsWork.updateMany({
      data: { startedOn: new Date(), trainingVersion: 1 },
      where: { assignmentId },
    });
    const people = await prisma.teamsPerson.findMany({
      select: { id: true, userId: true },
      where: { organizationId: org },
    });
    const owner = new Map(
      (
        await prisma.teamsWork.findMany({
          select: { id: true, personId: true },
          where: { assignmentId },
        })
      ).map((w) => [w.id, people.find((p) => p.id === w.personId)?.userId]),
    );
    await prisma.teamsOwnPart.createMany({
      data: works.map(({ id }) => ({
        doneAt: new Date(),
        language: "en",
        lessonId: randomUUID(),
        lessonVersion: 1,
        organizationId: org,
        position: 0,
        trainingId: fresh.id,
        userId: owner.get(id)!,
        workId: id,
      })),
    });
    const start = performance.now();
    let next = 0;
    let done = 0;
    let failed = 0;
    await Promise.all(
      Array.from({ length: 10 }, async () => {
        while (next < works.length) {
          const work = works[next++]!;
          await prisma
            .$transaction((tx) =>
              finishWork(tx, { facts: {}, now: new Date(), organizationId: org, workId: work.id }),
            )
            .then(
              (a) => {
                if (a.status === "done") done++;
                else failed++;
              },
              () => {
                failed++;
              },
            );
        }
      }),
    );
    rows.push(
      `${done} finishes, ${failed} not, in ${((performance.now() - start) / 1000).toFixed(1)} s`,
    );
    expect(rows.join("\n")).toBe("");
  }, 1_200_000);
});
