import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { writeLessonPictures } from "@zoonk/db/seed";
import { addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { describe, expect, it } from "vitest";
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
  EVERYBODY,
  companyWith,
  countTold,
  giveIt,
  listWorks,
  readAsks,
} from "../_test-utils/law-world";
import { listGiveable } from "../giving/list-giveable";
import { previewGiving } from "../giving/preview-giving";
import { findLanguagePair } from "../languages/language-pair";
import { seeCourse } from "../lessons/see-course";
import { seeLessonToCome } from "../lessons/see-lesson-to-come";
import { askForLesson } from "../lessons/write-ahead";
import { givePath } from "../path/give-path";
import { makePath } from "../path/make-path";
import { readInspectorFile } from "../proof/inspector";
import { readLawList } from "../required/list-laws";
import { listRequired } from "../required/list-required";
import { readOurCourse } from "../required/read-our-course";
import { readRequired } from "../required/read-required";
import { seeLaw } from "../required/see-law";
import { readBrief } from "../trainings/brief";
import { writeWhatFailed } from "../trainings/write-again";
import { openTriedLesson } from "../try/try-lesson";
import { settleLaws } from "./settle-laws";

/** Which file each lesson's picture is, but for the questions at the end. */
function readFiles(lessons: readonly { picture: { url: string } | null }[]) {
  return lessons.slice(0, -1).map(({ picture }) => picture?.url.split("/").at(-1));
}

describe("a law's course nobody wrote yet", () => {
  it("is offered like any other, and only giving it has it written", async () => {
    const CARD = "us-ai-at-work";
    await outlineLaw(CARD);
    const company = await companyWith(CARD);
    const { trainingId, world } = company;

    await expect(get(world, { capability: seeLaw, sent: { cardId: CARD } })).resolves.toMatchObject(
      { taught: "here" },
    );

    const { sections } = await get(world, { capability: readLawList, sent: {} });

    expect(
      sections.flatMap(({ laws }) => laws).find(({ cardId }) => cardId === CARD),
    ).toMatchObject({ lessons: 5, taught: "here" });

    const { trainings } = await get(world, { capability: listGiveable });

    expect(trainings.map(({ id }) => id)).toContain(trainingId);

    await expect(
      get(world, {
        capability: previewGiving,
        sent: { to: { kind: "everyone" }, what: { kind: "training", trainingId } },
      }),
    ).resolves.toMatchObject({ isReady: false });

    await get(world, { capability: readRequired, sent: { trainingId } });
    const before = foundRow(await readOurCourse({ cardId: CARD, locale: "en" }));

    expect(before).toMatchObject({ course: "waiting", hasFailed: false });
    expect(before.lessons).toHaveLength(6);
    await expect(listLawJobs(CARD)).resolves.toStrictEqual([]);

    await giveIt(company);

    await expect(readAsks(CARD)).resolves.toStrictEqual({ course: "writing", jobs: 1 });
  });

  it("is written once for everybody who gives it at the same second, and on nobody's bill", async () => {
    const CARD = "br-phishing";
    await outlineLaw(CARD);

    const companies = await Promise.all([
      companyWith(CARD, BRAZIL),
      companyWith(CARD, BRAZIL),
      companyWith(CARD, BRAZIL),
    ]);

    // With nothing left of a limit, a company's own lesson would be refused.
    await Promise.all(
      companies.map(({ world }) =>
        world.db.update(tables.teamsCompanies).set({ aiLimitMicros: 0n }),
      ),
    );

    await Promise.all(companies.map((company) => giveIt(company)));
    const jobs = await listLawJobs(CARD);

    expect(jobs).toHaveLength(1);

    await expect(
      Promise.all(companies.map((company) => listWorks(company))),
    ).resolves.toStrictEqual([[], [], []]);

    await runLaw(foundRow(jobs[0]));

    const works = await Promise.all(companies.map((company) => listWorks(company)));

    expect(works.map(({ length }) => length)).toStrictEqual([EVERYBODY, EVERYBODY, EVERYBODY]);

    const ids = companies.map(({ world }) => world.organizationId);

    await expect(
      db.$count(tables.brandHolds, matching.brandHolds({ organizationId: { in: ids } })),
    ).resolves.toBe(0);

    // The next company has it at once, and nothing more is written.
    const next = await companyWith(CARD, BRAZIL);
    await giveIt(next);

    await expect(listWorks(next)).resolves.toHaveLength(EVERYBODY);
    await expect(listLawJobs(CARD)).resolves.toHaveLength(1);
  });

  it("reaches nobody, and opens for nobody, before all of it is there", async () => {
    const CARD = "br-corruption";
    await outlineLaw(CARD);
    const company = await companyWith(CARD, BRAZIL);
    const { trainingId, world } = company;
    const { nina } = world.people;

    await giveIt(company);

    const { courses } = await readOurs(CARD);
    const lessons = courses[0]?.lessons ?? [];
    const [first, ...rest] = lessons;
    const last = foundRow(rest.at(-1));

    await Promise.all(
      lessons.slice(0, -1).map(({ id }) => setLesson(id, { contentStatus: "completed" })),
    );

    const half = foundRow(await readOurCourse({ cardId: CARD, locale: "pt" }));

    expect(half.course).toBe("writing");

    expect(half.lessons.map(({ isWritten }) => isWritten)).toStrictEqual([
      true,
      true,
      true,
      true,
      false,
    ]);

    expect(half.lessons.every(({ id }) => id === null)).toBe(true);

    const seeRow = async () => {
      const { trainings } = await get(world, { capability: listRequired, sent: {} });
      return trainings.find(({ id }) => id === trainingId);
    };

    const isInProof = async () => {
      const { trainings } = await get(world, {
        capability: readInspectorFile,
        sent: { shown: {} },
      });

      return trainings.some(({ id }) => id === trainingId);
    };

    await expect(seeRow()).resolves.toMatchObject({ isGiven: true, unwritten: "writing" });
    await expect(isInProof()).resolves.toBe(false);

    await expect(openTriedLesson(first?.id ?? "")).resolves.toBeNull();
    await expect(listWorks(company)).resolves.toStrictEqual([]);
    await expect(countTold(world)).resolves.toBe(0);

    // Whoever may take it alone sees its names, and none of them is theirs to start.
    await world.db
      .update(tables.teamsTrainings)
      .set({ isOpen: true })
      .where(eq(tables.teamsTrainings.id, trainingId));

    const seen = await get(world, {
      as: "nina",
      capability: seeCourse,
      sent: { givenId: trainingId },
    });

    expect(seen.lessons.map(({ isGoing, isWritten }) => ({ isGoing, isWritten }))).toStrictEqual(
      lessons.map(() => ({ isGoing: true, isWritten: false })),
    );

    await setLesson(last.id, { contentStatus: "completed" });
    await runLaw(foundRow((await listLawJobs(CARD))[0]));

    await expect(readOurCourse({ cardId: CARD, locale: "pt" })).resolves.toMatchObject({
      course: "written",
      isGoing: false,
    });

    await expect(listWorks(company, nina.id)).resolves.toHaveLength(1);
    await expect(countTold(world)).resolves.toBe(EVERYBODY);
    await expect(seeRow()).resolves.toMatchObject({ unwritten: null });
    await expect(isInProof()).resolves.toBe(true);
  });

  it("has its card's picture on each lesson, for whoever takes it too, and never what its writer drew", async () => {
    const CARD = "br-personal-data";
    const names = foundRow(findRequirement(CARD)).lessons.map(({ picture }) => picture);
    await writeLessonPictures({ db, named: names });
    const icons = await db.query.lessonIcons.findMany({ where: { name: { in: names } } });
    const fileOf = new Map(icons.map(({ name, url }) => [name, url?.split("/").at(-1)]));
    const files = names.map((name) => fileOf.get(name));

    await outlineLaw(CARD);
    const company = await companyWith(CARD, BRAZIL);
    await giveIt(company);

    const before = foundRow(await readOurCourse({ cardId: CARD, locale: "pt" }));

    expect(files).not.toContain(undefined);
    expect(readFiles(before.lessons)).toStrictEqual(files);

    await runLaw(foundRow((await listLawJobs(CARD))[0]));

    const [work] = await listWorks(company, company.world.people.nina.id);

    const { lessons } = await get(company.world, {
      as: "nina",
      capability: seeCourse,
      sent: { givenId: work?.id },
    });

    expect(readFiles(lessons)).toStrictEqual(files);
  });

  it("has its questions planned from its lessons, each on another line of the law", async () => {
    const CARD = "br-preventive-health";
    await outlineLaw(CARD);
    await giveIt(await companyWith(CARD, BRAZIL));
    const job = foundRow((await listLawJobs(CARD))[0]);

    const readTest = async () => {
      const { courses } = await readOurs(CARD);
      const test = courses[0]?.lessons.find(({ isTest }) => isTest);
      return foundRow(await db.query.lessons.findFirst({ where: { id: test?.id ?? "" } }));
    };

    await expect(readTest()).resolves.toMatchObject({ spec: null, specStatus: "pending" });

    await runLaw(job);

    await expect(readTest()).resolves.toMatchObject({
      contentStatus: "completed",
      spec: { screens: expect.arrayContaining([expect.objectContaining({ kind: "check" })]) },
      specStatus: "completed",
    });
  });
});

const SPAIN = { country: "ES", region: undefined };

/** The languages somebody asked for that are still to come. */
async function readWanted(cardId: string) {
  const { brief, courses } = await readOurs(cardId);
  const going = new Set(readBrief(brief).going.map(({ work }) => work));
  return courses.flatMap(({ courseId, language }) => (going.has(courseId) ? [language] : []));
}

describe("the languages of a law's course", () => {
  it("are the company's, its first one made from the law, and a later company has only its own added", async () => {
    const CARD = "eu-personal-data";
    await outlineLaw(CARD);
    const spanish = await companyWith(CARD, { ...SPAIN, languages: ["es"] });
    await giveIt(spanish);

    await expect(readWanted(CARD)).resolves.toStrictEqual(["es"]);

    await runLaw(foundRow((await listLawJobs(CARD))[0]));
    await giveIt(await companyWith(CARD, { ...SPAIN, languages: ["en", "es"] }));

    await expect(readWanted(CARD)).resolves.toStrictEqual(["en"]);

    const { courses, id: trainingId, organizationId } = await readOurs(CARD);
    const inEnglish = foundRow(courses.find(({ language }) => language === "en"));

    // What it's translated from, on the same drawings.
    await expect(
      findLanguagePair(db, { courseId: inEnglish.courseId, organizationId, trainingId }),
    ).resolves.toMatchObject({ first: { language: "es" }, other: { language: "en" } });
  });

  it("are each waited for by whoever reads them, and never by whoever reads one that's there", async () => {
    const CARD = "us-health-privacy";
    await outlineLaw(CARD);
    const company = await companyWith(CARD, { languages: ["en", "es"] });
    const { world } = company;
    const { carla, nina } = world.people;

    await world.db
      .update(tables.teamsPeople)
      .set({ language: "es" })
      .where(eq(tables.teamsPeople.id, carla.id));

    await giveIt(company);

    await expect(readWanted(CARD)).resolves.toStrictEqual(["en", "es"]);

    const { courses } = await readOurs(CARD);
    const taught = courses[1]?.lessons.find(({ isTest }) => !isTest);
    const countTheirs = async (id: string) => (await listWorks(company, id)).length;
    const seenAsOpened: number[][] = [];

    await runLaw(foundRow((await listLawJobs(CARD))[0]), {
      fails: [taught?.title ?? ""],
      whenOpen: async () => {
        seenAsOpened.push([await countTheirs(nina.id), await countTheirs(carla.id)]);
      },
    });

    // It failed, so they have the one that's there instead of waiting for nobody, and whoever runs it hears whose.
    expect(seenAsOpened).toStrictEqual([
      [1, 0],
      [1, 1],
    ]);

    const seen = () => {
      const sent = { trainingId: company.trainingId };
      return get(world, { capability: readRequired, sent });
    };

    await expect(seen()).resolves.toMatchObject({
      ours: { course: "written", failedLanguages: ["es"], hasFailed: false },
      withoutTheirs: { language: "es", people: 1 },
    });

    await get(world, { capability: writeWhatFailed, sent: { trainingId: company.trainingId } });

    await expect(seen()).resolves.toMatchObject({
      ours: { failedLanguages: [] },
      withoutTheirs: null,
    });
  });
});

describe("a law's lesson that couldn't be written", () => {
  it("is tried again in the language it failed in, and in no other the company has", async () => {
    const CARD = "eu-corruption";
    await outlineLaw(CARD);
    const GERMANY = { country: "DE", region: "BE" };
    await giveIt(await companyWith(CARD, { ...GERMANY, languages: ["en"] }));
    const failed = (await readOurs(CARD)).courses[0]?.lessons[0]?.title ?? "";
    await runLaw(foundRow((await listLawJobs(CARD))[0]), { fails: [failed] });

    const { trainingId, world } = await companyWith(CARD, { ...GERMANY, languages: ["en", "de"] });
    await get(world, { as: "writer", capability: writeWhatFailed, sent: { trainingId } });

    await expect(readWanted(CARD)).resolves.toStrictEqual(["en"]);
  });

  it("is tried again by whoever runs training, a few times a day, and nobody's work waits on a new giving", async () => {
    const CARD = "br-ai-at-work";
    await outlineLaw(CARD);
    const company = await companyWith(CARD, BRAZIL);
    const { trainingId, world } = company;

    // Nothing was asked for, so nothing failed.
    await get(world, { as: "writer", capability: writeWhatFailed, sent: { trainingId } });

    await expect(listLawJobs(CARD)).resolves.toStrictEqual([]);

    await giveIt(company);

    const failed = (await readOurs(CARD)).courses[0]?.lessons[1]?.title ?? "";
    await runLaw(foundRow((await listLawJobs(CARD)).at(-1)), { fails: [failed] });

    const seen = foundRow(await readOurCourse({ cardId: CARD, locale: "pt" }));

    expect(seen).toMatchObject({ course: "waiting", failedLanguages: ["pt"], hasFailed: true });

    expect(seen.lessons.map(({ hasFailed }) => hasFailed)).toStrictEqual([
      false,
      true,
      false,
      false,
      true,
    ]);

    const again = () => ask(world, { capability: writeWhatFailed, sent: { trainingId } });
    const countTries = async () => readBrief((await readOurs(CARD)).brief).asked.length;

    await expect(again()).resolves.toMatchObject({ status: "ready" });
    // Pressed twice, it's the same one.
    await expect(again()).resolves.toMatchObject({ status: "ready" });
    await expect(countTries()).resolves.toBe(2);

    await runLaw(foundRow((await listLawJobs(CARD)).at(-1)), { fails: [failed] });
    await again();
    await runLaw(foundRow((await listLawJobs(CARD)).at(-1)), { fails: [failed] });

    await expect(again()).resolves.toStrictEqual({ reason: "tooMany", status: "refused" });
    await expect(countTries()).resolves.toBe(3);

    // Giving it is never refused for that: they get it once it's there.
    await expect(giveIt(await companyWith(CARD, BRAZIL))).resolves.toMatchObject({
      people: EVERYBODY,
    });
  });

  it("is asked for by whoever has the course and opens it, with the plan giving it needs", async () => {
    const CARD = "br-protective-equipment";
    await outlineLaw(CARD);
    const { trainingId, world } = await companyWith(CARD, BRAZIL);

    await world.db
      .update(tables.teamsTrainings)
      .set({ isOpen: true })
      .where(eq(tables.teamsTrainings.id, trainingId));

    const given = { givenId: trainingId };
    const { lessons } = await get(world, { as: "nina", capability: seeCourse, sent: given });
    const sent = { ...given, lessonId: lessons[0]?.id };
    const see = () => get(world, { as: "nina", capability: seeLessonToCome, sent });

    await expect(see()).resolves.toMatchObject({ canAsk: true, isGoing: false, isWritten: false });
    await expect(listLawJobs(CARD)).resolves.toStrictEqual([]);

    await expect(get(world, { as: "nina", capability: askForLesson, sent })).resolves.toStrictEqual(
      { isWritten: false },
    );

    await expect(see()).resolves.toMatchObject({ isGoing: true });
    await expect(listLawJobs(CARD)).resolves.toHaveLength(1);
  });
});

describe("the day of a course that had to be written first", () => {
  it("counts from when they're told, and is never before that", async () => {
    const CARD = "us-customer-data";
    await outlineLaw(CARD);
    const inDays = await companyWith(CARD);
    const byDay = await companyWith(CARD);
    const { nina } = inDays.world.people;
    const today = getDateInTimeZone({ date: new Date(), timeZone: "America/New_York" });

    await giveIt(inDays, { by: { days: 10, kind: "daysIn" } });
    await giveIt(byDay, { by: { day: toIsoDay(today), kind: "day" } });

    // Given three days ago, as the day of the giving says.
    await Promise.all(
      [inDays, byDay].map(({ world }) =>
        world.db
          .update(tables.teamsAssignments)
          .set({ createdAt: addDays(new Date(), -3), datedOn: addDays(today, -3) })
          .where(
            eq(
              tables.teamsAssignments.trainingId,
              world === inDays.world ? inDays.trainingId : byDay.trainingId,
            ),
          ),
      ),
    );

    await runLaw(foundRow((await listLawJobs(CARD))[0]));

    const [counted] = await listWorks(inDays, nina.id);
    const [picked] = await listWorks(byDay, byDay.world.people.nina.id);

    expect(Number(counted?.dueOn)).toBeGreaterThanOrEqual(Number(addDays(today, 10)));
    expect(Number(picked?.dueOn)).toBeGreaterThanOrEqual(Number(today));
  });
});

describe("a law newer than our last daily round", () => {
  it("is given like any other, and its lessons have their names from then on", async () => {
    const CARD = "gb-bribery";
    const company = await companyWith(CARD, { country: "GB", region: "ENG" });

    const before = foundRow(await readOurCourse({ cardId: CARD, locale: "en" }));

    expect(before.course).toBe("waiting");
    expect(before.lessons.length).toBeGreaterThan(1);

    await giveIt(company);

    await expect(listWorks(company)).resolves.toStrictEqual([]);
    await expect(readAsks(CARD)).resolves.toStrictEqual({ course: "writing", jobs: 1 });
  });
});

describe("a law's course in a first month", () => {
  it("is written once the month is given, and not while somebody makes it", async () => {
    const CARD = "br-safety-basics";
    await outlineLaw(CARD);
    const { trainingId, world } = await companyWith(CARD, BRAZIL);

    const { pathId } = await get(world, {
      capability: makePath,
      sent: {
        from: {
          kind: "rows",
          things: [{ at: null, day: 2, kind: "learn", trainingId }],
          title: "First month",
        },
      },
    });

    await expect(listLawJobs(CARD)).resolves.toStrictEqual([]);

    await get(world, { capability: givePath, sent: { pathId, to: { kind: "everyone" } } });

    await expect(listLawJobs(CARD)).resolves.toHaveLength(1);
  });
});

describe("a law's course our staff sent", () => {
  it("opens, and reaches whoever waited for it", async () => {
    const CARD = "gb-fraud";
    await outlineLaw(CARD);
    const company = await companyWith(CARD, { country: "GB", region: "ENG" });
    await giveIt(company);

    const { courses } = await readOurs(CARD);

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(
        matching.lessons({
          id: { in: courses.flatMap(({ lessons }) => lessons.map(({ id }) => id)) },
        }),
      );

    await settleLaws();
    await giveOwedLaw(CARD);

    await expect(listWorks(company)).resolves.toHaveLength(EVERYBODY);
  });
});
