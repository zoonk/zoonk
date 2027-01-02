import { eq, foundRow, matching, tables } from "@zoonk/db";
import { addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { afterEach, describe, expect, it, vi } from "vitest";
import { endContracts } from "../../_test-utils/contract-fixture";
import { inTurn } from "../../_utils/in-turn";
import { endFollowUp, listFollowUps } from "../../follow-ups/follow-up-rows";
import { findRequirement } from "../../requirements/requirements";
import { ask, get } from "../_test-utils/ask-teams";
import {
  giveOwedLaw,
  listLawJobs,
  outlineLaw,
  readOurs,
  runLaw,
  setLesson,
} from "../_test-utils/law-jobs";
import {
  BRAZIL,
  BRITAIN,
  EVERYBODY,
  companyWith,
  countTold,
  giveIt,
  listWorks,
} from "../_test-utils/law-world";
import { sendMessage } from "../_test-utils/send-message";
import { type TeamsWorld } from "../_test-utils/teams-world";
import { give } from "../giving/give";
import { takeBack } from "../giving/stop-giving";
import { changePath } from "../path/change-path";
import { givePath } from "../path/give-path";
import { makePath } from "../path/make-path";
import { sayAway } from "../people/say-away";
import { keepOurTrainings } from "../required/keep-our-trainings";
import { readRequired } from "../required/read-required";
import { listRenewalLots, renew } from "../today/company-day";
import { readBrief } from "../trainings/brief";
import { writeWhatFailed } from "../trainings/write-again";
import { settleWritten } from "./settle-laws";

const GERMANY = { country: "DE", languages: ["de"], region: "BE" };

const COME_LATER_DAYS = 4;

const today = () => getDateInTimeZone({ date: new Date(), timeZone: "America/New_York" });

function makeMonth(world: TeamsWorld, things: readonly Record<string, unknown>[]) {
  return get(world, {
    capability: makePath,
    sent: { from: { kind: "rows", things, title: "First week" } },
  });
}

/** Nina's, with the law's course on its first day. */
async function startMonthToday({ trainingId, world }: Awaited<ReturnType<typeof companyWith>>) {
  const { pathId } = await makeMonth(world, [{ at: null, day: 1, kind: "learn", trainingId }]);
  const to = { day: toIsoDay(today()), kind: "person", personId: world.people.nina.id };
  await get(world, { capability: givePath, sent: { pathId, to } });
}

function listNotices(world: TeamsWorld, personId: string) {
  return world.db.query.teamsMessages.findMany({
    orderBy: { id: "asc" },
    where: { kind: "given", personId },
  });
}

/** As a run leaves it that stopped before it opened it. */
async function writeAllOf(cardId: string): Promise<void> {
  const { courses } = await readOurs(cardId);

  await Promise.all(
    (courses[0]?.lessons ?? []).map(({ id }) => setLesson(id, { contentStatus: "completed" })),
  );
}

function goOn(days: number): void {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(addDays(new Date(), days));
}

describe("asking for a law's course", () => {
  it("needs what giving it does: a plan that lives, or an open company with one person", async () => {
    const CARD = "gb-screens";
    await outlineLaw(CARD);
    const { trainingId, world } = await companyWith(CARD, BRITAIN);

    const { pathId } = await makeMonth(world, [
      { at: null, day: 3, kind: "do", who: null, words: "Meet Alan" },
    ]);

    await get(world, { capability: givePath, sent: { pathId, to: { kind: "everyone" } } });
    await endContracts(world.organizationId);

    const change = { kind: "row", thing: { at: null, day: 2, kind: "learn", trainingId } };

    await expect(
      ask(world, { as: "writer", capability: changePath, sent: { change, pathId } }),
    ).resolves.toStrictEqual({ reason: "noPlan", status: "refused" });

    await world.db
      .update(tables.teamsStays)
      .set({ toDay: new Date() })
      .where(
        matching.teamsStays({ personId: { ne: world.people.victor.id }, toDay: { isNull: true } }),
      );

    await world.db.update(tables.teamsCompanies).set({ closedAt: new Date() });

    const giveAlone = () =>
      ask(world, {
        as: "victor",
        capability: give,
        sent: {
          by: null,
          to: { kind: "everyone" },
          what: { kind: "training", trainingId },
          whoeverJoins: true,
        },
      });

    await expect(giveAlone()).resolves.toStrictEqual({ reason: "noPlan", status: "refused" });
    await expect(listLawJobs(CARD)).resolves.toStrictEqual([]);

    await world.db.update(tables.teamsCompanies).set({ closedAt: null });

    await expect(giveAlone()).resolves.toMatchObject({ status: "ready" });
    await expect(listLawJobs(CARD)).resolves.toHaveLength(1);
  });

  it("keeps each language somebody wants, whichever run comes first, and whoever reads it waits for it", async () => {
    const CARD = "eu-ai-at-work";
    await outlineLaw(CARD);
    const english = await companyWith(CARD, { ...GERMANY, languages: ["en"] });
    const german = await companyWith(CARD, GERMANY);
    await giveIt(english);
    await giveIt(german);

    const [first, second] = await listLawJobs(CARD);
    const inGerman: number[] = [];

    await runLaw(foundRow(second), {
      whenOpen: async () => {
        inGerman.push((await listWorks(german)).length);
      },
    });

    await runLaw(foundRow(first));

    // The English course alone was there first, and nobody who reads German began that one.
    expect(inGerman).toStrictEqual([0, EVERYBODY]);

    const { brief, courses } = await readOurs(CARD);

    const ready = courses.filter(({ isReady }) => isReady).map(({ language }) => language);

    expect(ready).toStrictEqual(["en", "de"]);

    expect(brief).toMatchObject({ going: [] });

    await expect(listWorks(english)).resolves.toHaveLength(EVERYBODY);
    await expect(countTold(german.world)).resolves.toBe(EVERYBODY);
  });

  it("has the company's language written when our daily round hadn't added that one yet", async () => {
    const CARD = "eu-cyber-directors";
    await keepOurTrainings({ cards: [{ ...foundRow(findRequirement(CARD)), languages: [] }] });
    const company = await companyWith(CARD, GERMANY);
    await giveIt(company);
    await runLaw(foundRow((await listLawJobs(CARD))[0]));

    const { courses } = await readOurs(CARD);
    const ready = courses.filter(({ isReady }) => isReady).map(({ language }) => language);

    expect(ready).toStrictEqual(["de"]);
    await expect(listWorks(company)).resolves.toHaveLength(EVERYBODY);
  });

  it("outlives the end of the run that failed before it, delivered twice", async () => {
    const CARD = "br-harassment";
    await outlineLaw(CARD);
    const company = await companyWith(CARD, BRAZIL);
    await giveIt(company);

    const { brief, courses } = await readOurs(CARD);
    const failedAsk = foundRow(readBrief(brief).going[0]).by;
    const fails = [foundRow(courses[0]?.lessons[0]).title];
    await runLaw(foundRow((await listLawJobs(CARD))[0]), { fails });

    await get(company.world, {
      capability: writeWhatFailed,
      sent: { trainingId: company.trainingId },
    });

    await settleWritten(failedAsk);
    await runLaw(foundRow((await listLawJobs(CARD)).at(-1)));

    await expect(listWorks(company)).resolves.toHaveLength(EVERYBODY);
  });
});

describe("whoever waited for a law's course", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("still has it in their first month when its day went by", async () => {
    const CARD = "gb-safety-basics";
    await outlineLaw(CARD);
    const company = await companyWith(CARD, BRITAIN);
    const { world } = company;
    const { nina } = world.people;
    await startMonthToday(company);

    goOn(COME_LATER_DAYS);
    await runLaw(foundRow((await listLawJobs(CARD))[0]));

    const [work] = await listWorks(company, nina.id);

    expect(Number(work?.dueOn)).toBeGreaterThanOrEqual(Number(today()));
    await expect(countTold(world)).resolves.toBe(1);
  });

  it("is told of it once, whichever giving brought it, and once they're back when they were away", async () => {
    const CARD = "gb-phishing";
    await outlineLaw(CARD);
    const company = await companyWith(CARD, BRITAIN);
    const { world } = company;
    const personId = world.people.nina.id;
    await giveIt(company);
    await giveIt(company, { by: { days: 10, kind: "daysIn" } });

    const sayTheyAre = (away: { from: string; until: null } | null) =>
      get(world, { capability: sayAway, sent: { away, personId } });

    await sayTheyAre({ from: toIsoDay(today()), until: null });
    await runLaw(foundRow((await listLawJobs(CARD))[0]));

    await expect(listWorks(company)).resolves.toHaveLength(EVERYBODY - 1);
    await expect(countTold(world)).resolves.toBe(EVERYBODY - 1);

    await sayTheyAre(null);

    await expect(listWorks(company, personId)).resolves.toHaveLength(1);
    await expect(countTold(world)).resolves.toBe(EVERYBODY);
  });

  it("is told of it whatever brought it, such as something else taken back before it was delivered", async () => {
    const CARD = "gb-data-protection";
    await outlineLaw(CARD);
    const company = await companyWith(CARD, BRITAIN);
    const { world } = company;
    const { nina } = world.people;

    const { assignmentId } = await giveIt(company, {
      to: { groupIds: [], kind: "some", personIds: [nina.id] },
      what: { kind: "task", words: "Check in" },
      whoeverJoins: false,
    });

    const [task] = await listNotices(world, nina.id);
    await sendMessage({ id: task?.id ?? "", now: foundRow(task).notBefore });
    await giveIt(company);
    await writeAllOf(CARD);
    await settleWritten(null);

    const work = await world.db.query.teamsWorks.findFirst({ where: { assignmentId } });
    await get(world, { capability: takeBack, sent: { workId: work?.id } });
    await giveOwedLaw(CARD);

    const [, law] = await listNotices(world, nina.id);

    await expect(
      sendMessage({ id: law?.id ?? "", now: foundRow(law).notBefore }),
    ).resolves.toMatchObject({ facts: { things: [{ kind: "training" }] } });
  });

  it("has it from their company's next day when its delivery stopped", async () => {
    const CARD = "gb-ai-at-work";
    await outlineLaw(CARD);
    const company = await companyWith(CARD, BRITAIN);
    const { organizationId } = company.world;
    await giveIt(company, { everyMonths: null });

    goOn(COME_LATER_DAYS);
    await writeAllOf(CARD);
    await settleWritten(null);

    const now = new Date();
    const lots = await listRenewalLots({ now, organizationId });
    await inTurn(lots, (personIds) => renew({ now, organizationId, personIds }));

    await expect(listWorks(company)).resolves.toHaveLength(EVERYBODY);
    await expect(countTold(company.world)).resolves.toBe(EVERYBODY);
  });

  it("has as long as the day they're told when it came the evening of its day", async () => {
    const CARD = "gb-harassment";
    const FRIDAY_MORNING = new Date("2027-01-08T15:00:00Z");
    const FRIDAY_NIGHT = new Date("2027-01-09T00:30:00Z");
    vi.useFakeTimers({ now: FRIDAY_MORNING, toFake: ["Date"] });
    await outlineLaw(CARD);
    const company = await companyWith(CARD, BRITAIN);
    const { world } = company;
    const { nina } = world.people;
    await startMonthToday(company);

    vi.setSystemTime(FRIDAY_NIGHT);
    await runLaw(foundRow((await listLawJobs(CARD))[0]));

    await expect(listWorks(company, nina.id)).resolves.toMatchObject([
      { dueOn: new Date("2027-01-11") },
    ]);

    await expect(listNotices(world, nina.id)).resolves.toMatchObject([
      { notBefore: new Date("2027-01-11T14:00:00Z") },
    ]);
  });

  it("has it after the run that wrote it stopped, since opening it owes it to them", async () => {
    const CARD = "gb-equality";
    await outlineLaw(CARD);
    const company = await companyWith(CARD, BRITAIN);
    await giveIt(company, { everyMonths: null });
    await endFollowUp(foundRow((await listFollowUps(company.world.people.maya.userId))[0]));
    await writeAllOf(CARD);
    goOn(COME_LATER_DAYS);
    await keepOurTrainings({ cards: [foundRow(findRequirement(CARD))] });
    await giveOwedLaw(CARD);

    await expect(listWorks(company)).resolves.toHaveLength(EVERYBODY);
    await expect(countTold(company.world)).resolves.toBe(EVERYBODY);
  });

  it("has the other language once theirs failed, and counts among its readers when it's the company's own", async () => {
    const CARD = "eu-phishing";
    await outlineLaw(CARD);
    await giveIt(await companyWith(CARD, { ...GERMANY, languages: ["en"] }));
    await runLaw(foundRow((await listLawJobs(CARD))[0]));

    const company = await companyWith(CARD, GERMANY);
    const { trainingId, world } = company;

    await world.db
      .update(tables.teamsPeople)
      .set({ language: "en" })
      .where(eq(tables.teamsPeople.id, world.people.nina.id));

    await giveIt(company);

    const { courses } = await readOurs(CARD);
    const inGerman = courses.find(({ language }) => language === "de");
    const fails = [foundRow(inGerman?.lessons[0]).title];
    await runLaw(foundRow((await listLawJobs(CARD))[1]), { fails });

    await expect(listWorks(company)).resolves.toHaveLength(EVERYBODY);

    await expect(
      get(world, { capability: readRequired, sent: { trainingId } }),
    ).resolves.toMatchObject({
      ours: { failedLanguages: ["de"], isGoing: false },
      withoutTheirs: { language: "de", people: EVERYBODY - 1 },
    });
  });
});
