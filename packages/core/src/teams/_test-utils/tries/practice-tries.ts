import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { sofaArrivedTorn } from "../../../practice/ready/sofa-arrived-torn";
import { startPractice } from "../../../practice/start-practice";
import { seeCompanyWords, seeWhatsLeft } from "../../required/finish-mine";
import { seeNotice } from "../../settings/own-notice";
import { get } from "../ask-teams";
import { innerTeams } from "../capabilities";
import { certificateOf } from "../files-of";
import { placeAt, playAs } from "../given-course";
import { startPaying } from "../paying-team";
import { takeAlone } from "../take-alone";
import { type TeamsWorld } from "../teams-world";
import { type Try } from "./try";

/** One the first months ask as a question today, whose answer can be "not yet". */
async function askAsQuestion({ db, pathId }: TeamsWorld): Promise<void> {
  const path = foundRow(await db.query.teamsPaths.findFirst({ where: { id: pathId } }));

  const rows = JSON.parse(
    JSON.stringify(path.rows).replaceAll('"kind":"do"', '"kind":"say"'),
  ) as unknown;

  await db.update(tables.teamsPaths).set({ rows }).where(eq(tables.teamsPaths.id, pathId));

  await db
    .update(tables.teamsWorks)
    .set({ dueOn: new Date() })
    .where(eq(tables.teamsWorks.kind, "task"));
}

export async function openRun(world: TeamsWorld): Promise<{ runId: string }> {
  await startPaying(world);

  const { runId } = await get(world, {
    as: "nina",
    capability: startPractice,
    sent: { channel: "chat", isHard: false, situationId: world.practice.situationId, workId: null },
  });

  return { runId };
}

async function writeCompanyWords(world: TeamsWorld): Promise<{ workId: string }> {
  const workId = world.refunds.workOf("nina");

  await world.db
    .update(tables.teamsTrainings)
    .set({ companyFacts: { words: { emergencyPlan: "Out by the back door, then call 911." } } })
    .where(eq(tables.teamsTrainings.id, world.refunds.trainingId));

  return { workId };
}

export const PRACTICE_TRIES: Partial<Record<string, Try>> = {
  answerForNewPerson: {
    as: "marcus",
    input: async (world) => {
      await askAsQuestion(world);
      return { answer: "notYet", workId: world.checkOf("marcus") };
    },
  },
  answerForWhoTheyLead: {
    as: "leo",
    input: async (world) => {
      await askAsQuestion(world);
      return { answer: "notYet", workId: world.checkOf("priya") };
    },
  },
  askSituationTest: {
    input: async (world) => {
      await startPaying(world);
      const { situationId } = world.practice;

      await world.db
        .update(tables.teamsSituations)
        .set({ page: { ...sofaArrivedTorn.page, offer: "The one on display." }, state: "draft" })
        .where(eq(tables.teamsSituations.id, situationId));

      return { situationId };
    },
  },
  claimPracticeLine: {
    as: "nina",
    input: async (world) => ({
      ...(await openRun(world)),
      requestId: randomUUID(),
      text: "When do you need it?",
    }),
  },
  claimPracticeReview: {
    as: "nina",
    input: ({ practice }) => ({ runId: practice.phoneRunOf("nina") }),
  },
  claimSituation: {
    input: async (world) => {
      await startPaying(world);
      return { requestId: randomUUID() };
    },
  },
  countAlone: {
    as: "nina",
    input: async (world) => {
      await takeAlone(world);
      return { givenId: world.refunds.workOf("nina") };
    },
  },
  dropPracticeLine: {
    as: "nina",
    input: ({ practice }) => ({ position: 1, runId: practice.phoneRunOf("nina") }),
  },
  goBackInPractice: {
    as: "nina",
    input: async (world) => {
      await startPaying(world);
      return { position: 1, runId: world.practice.runOf("nina") };
    },
  },
  keepSituation: {
    input: async (world) => {
      await startPaying(world);

      const { holdId } = z
        .object({ holdId: z.string() })
        .parse(
          await get(world, {
            capability: innerTeams("claimSituation"),
            sent: { requestId: randomUUID() },
          }),
        );

      return { holdId, language: "en", page: sofaArrivedTorn.page };
    },
  },
  markNoticeRead: {
    as: "nina",
    input: async (world) => {
      const { version } = await get(world, { as: "nina", capability: seeNotice });
      return { language: "en", version, words: "What it sees of you." };
    },
  },
  openTry: {
    as: "writer",
    input: async (world) => {
      await startPaying(world);

      return {
        channel: "chat",
        isHard: false,
        language: "en",
        page: sofaArrivedTorn.page,
        situationId: world.practice.situationId,
      };
    },
  },
  sayItHelped: {
    as: "nina",
    input: async (world) => {
      const givenId = world.refunds.workOf("nina");
      const lesson = foundRow(world.refunds.lessons[0]);
      const { move } = playAs(world, "nina", { givenId, lessonId: lesson.id });
      await move(placeAt(foundRow(lesson.steps[1]).id));
      return { givenId, helped: true };
    },
  },
  sayWordsRead: {
    as: "nina",
    input: async (world) => {
      const sent = await writeCompanyWords(world);
      const { hash } = await get(world, { as: "nina", capability: seeCompanyWords, sent });
      return { ...sent, textHash: hash };
    },
  },
  seeCompanyWords: { as: "nina", input: writeCompanyWords },
  seePracticeHint: { as: "nina", input: openRun },
  showPractice: {
    as: "nina",
    input: ({ people, practice }) => ({ runId: practice.phoneRunOf("nina"), toId: people.maya.id }),
  },
  signPolicy: {
    as: "nina",
    input: async (world) => {
      const workId = world.refunds.workOf("nina");

      const { name, policy } = await get(world, {
        as: "nina",
        capability: seeWhatsLeft,
        sent: { workId },
      });

      return { how: "tap", name, textHash: policy?.hash, workId };
    },
  },
  startHelp: {
    as: "nina",
    input: async (world) => {
      await startPaying(world);

      return {
        givenId: world.refunds.workOf("nina"),
        lessonId: world.refunds.lessons[0]?.id,
        requestId: randomUUID(),
        stepId: null,
        version: 1,
      };
    },
  },
  startReadingPhoto: {
    as: "nina",
    input: async (world) => {
      await startPaying(world);
      const { organizationId, people } = world;
      return { url: certificateOf({ organizationId, personId: people.nina.id }) };
    },
  },
  startReadyPractice: {
    as: "nina",
    input: async (world) => {
      await startPaying(world);
      return { locale: "en", readyId: sofaArrivedTorn.id };
    },
  },
};
