import { randomUUID } from "node:crypto";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { addLaw } from "../../required/add-law";
import { get } from "../ask-teams";
import { placeAt, playAs } from "../given-course";
import { writeOurTrainings } from "../our-trainings";
import { makeCourse } from "../teams-courses";
import { type TeamsWorld } from "../teams-world";
import { COURSE_TRIES } from "../tries/course-tries";
import { CLASS_READS } from "./class-reads";
import { COMPANY_READS } from "./company-reads";
import { DRAFT_READS } from "./draft-reads";
import { FAILED_LANGUAGE_READS } from "./failed-language";
import { startPast } from "./fill-people";
import { findWritten } from "./fill-practice";
import { type FullRead } from "./full-read";
import { LANGUAGE_READS } from "./language-reads";
import { LAW_READS } from "./law-reads";
import { LEFT_READS } from "./left-reads";
import { MONEY_READS } from "./money-reads";
import { MONTH_READS } from "./month-reads";
import { OWN_READS } from "./own-reads";
import { TEAM_READS } from "./team-reads";
import { YOUNG_READS } from "./young-reads";

const SHORT = 8;
const PHISHING = "us-phishing-cards";

async function runsOf(world: TeamsWorld, index: number): Promise<{ runId: string }> {
  const runs = await world.db.query.practiceRuns.findMany({
    orderBy: { id: "desc" },
    where: {
      createdAt: { gt: new Date(Date.now() - MS_PER_DAY) },
      userId: world.people.nina.userId,
    },
  });

  return { runId: foundRow(runs[index]).id };
}

const RUNS: readonly FullRead[] = Array.from({ length: 5 }, (_, index) => ({
  as: "nina",
  input: (world) => runsOf(world, index),
}));

/** The way in to a new version of a lesson somebody still has to read. */
async function waitForYes(world: TeamsWorld): Promise<{ trainingId: string }> {
  await COURSE_TRIES.publishCourseChanges?.input(world, "maya");
  return { trainingId: world.draft.trainingId };
}

async function nameInLibrary(): Promise<{ words: string }> {
  const words = `Zymurgy${randomUUID().slice(0, SHORT)}`;
  const { chapterIds } = await makeCourse({ organizationId: null });

  await db
    .update(tables.chapters)
    .set({ title: words })
    .where(matching.chapters({ id: { in: [...chapterIds] } }));

  return { words };
}

async function startLesson(world: TeamsWorld): Promise<{ givenId: string; lessonId: string }> {
  const lesson = foundRow(world.refunds.lessons[1]);
  const at = { givenId: world.refunds.workOf("priya"), lessonId: lesson.id };
  await playAs(world, "priya", at).move(placeAt(foundRow(lesson.steps[1]).id));
  return at;
}

/** A course on a law of the company's country, on its list. */
async function addPhishing(world: TeamsWorld): Promise<void> {
  await writeOurTrainings(PHISHING);
  await get(world, { capability: addLaw, sent: { cardId: PHISHING } });
}

/** A draft for something the company has, or Zoonk does. */
function needWhatIsThere(kind: "law" | "library" | "yours"): FullRead["input"] {
  return async ({ db: client, draft, refunds }) => {
    const { trainingId } = draft;

    if (kind === "law") {
      await writeOurTrainings(PHISHING);
    }

    const theirs = await client.query.teamsTrainings.findFirst({
      where: { id: refunds.trainingId },
    });

    const titles = {
      law: () => "Phishing",
      library: async () => (await nameInLibrary()).words,
      yours: () => `${foundRow(theirs).title}, at the counter`,
    };

    await client
      .update(tables.teamsTrainings)
      .set({ title: await titles[kind]() })
      .where(matching.teamsTrainings({ id: trainingId }));

    return { trainingId };
  };
}

/** It opened to learn about phishing, and hasn't given anybody anything. */
async function giveNothing({ db: client }: TeamsWorld): Promise<Record<string, never>> {
  await client.delete(tables.teamsWorks);
  await client.delete(tables.teamsAssignments);

  await client
    .insert(tables.teamsHistories)
    .values({ after: { need: "spot phishing" }, by: "person", what: "openCompany" });

  return {};
}

/** One who drew their face. Everything else in it was done by somebody with a photo. */
async function doneByLeo({ db: client, people: { leo } }: TeamsWorld) {
  await client
    .insert(tables.teamsHistories)
    .values({ by: "person", personId: leo.id, personName: "Leo Martins", what: "openCompany" });

  return {};
}

async function retireCourses({ db: client }: TeamsWorld): Promise<void> {
  await client
    .update(tables.teamsTrainings)
    .set({ state: "retired" })
    .where(matching.teamsTrainings({ cardId: { isNull: true } }));
}

const OTHER_READS: Partial<Record<string, readonly FullRead[]>> = {
  readHistory: [{ input: doneByLeo, isOwnWorld: true }],
  readPastTraining: [{ input: async (world) => ({ listId: await startPast(world) }) }],
  readPracticeForModel: RUNS,
  searchLibrary: [
    { input: nameInLibrary },
    { input: (world) => addPhishing(world).then(() => ({ words: "phishing" })), isOwnWorld: true },
  ],
  searchMade: [
    {
      input: () => writeOurTrainings(PHISHING).then(() => ({ search: "phishing" })),
      isOwnWorld: true,
    },
  ],
  seeCourseChanges: [{ input: waitForYes, isOwnWorld: true }],
  seeDayOne: [
    { input: giveNothing, isOwnWorld: true },
    {
      input: async (world) => {
        await giveNothing(world);
        await retireCourses(world);
        return {};
      },
      isOwnWorld: true,
    },
    {
      input: async (world) => {
        await addPhishing(world);
        await giveNothing(world);
        await retireCourses(world);
        await world.db.update(tables.teamsSituations).set({ state: "retired" });
        return {};
      },
      isOwnWorld: true,
    },
  ],
  seeDocumentPage: [
    { input: ({ draft }) => ({ documentId: draft.addressId, page: 2 }) },
    { input: ({ draft }) => ({ documentId: draft.addressId, pointId: draft.pointId }) },
  ],
  seeLesson: [{ as: "priya", input: startLesson }],
  seePerson: [
    { input: ({ people }) => ({ personId: people.priya.id }) },
    { input: ({ people }) => ({ personId: people.marcus.id }) },
  ],
  seePractice: RUNS,
  seeSituation: [
    { as: "nina", input: async (world) => ({ ...(await findWritten(world)), workId: null }) },
    {
      as: "nina",
      input: ({ practice }) => ({
        situationId: practice.situationId,
        workId: practice.askedWorkOf("nina"),
      }),
    },
    {
      as: "nina",
      input: ({ practice, refunds }) => ({
        situationId: practice.situationId,
        workId: refunds.workOf("nina"),
      }),
    },
  ],
  seeSituationPage: [{ input: findWritten }],
  seeTraining: [{ input: ({ refunds }) => ({ trainingId: refunds.trainingId }) }],
  seeWhatFits: [
    { input: needWhatIsThere("yours"), isOwnWorld: true },
    { input: needWhatIsThere("law"), isOwnWorld: true },
    { input: needWhatIsThere("library"), isOwnWorld: true },
  ],
};

const ALL = [
  DRAFT_READS,
  LANGUAGE_READS,
  FAILED_LANGUAGE_READS,
  LAW_READS,
  LEFT_READS,
  MONEY_READS,
  MONTH_READS,
  COMPANY_READS,
  OTHER_READS,
  OWN_READS,
  TEAM_READS,
  YOUNG_READS,
  CLASS_READS,
];

/** What each read is asked besides its case, so every field it has is seen with something in it. */
export const FULL_READS: Partial<Record<string, readonly FullRead[]>> = Object.fromEntries(
  [...new Set(ALL.flatMap((reads) => Object.keys(reads)))].map((name) => [
    name,
    ALL.flatMap((reads) => reads[name] ?? []),
  ]),
);
