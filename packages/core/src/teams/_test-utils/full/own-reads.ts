import { randomUUID } from "node:crypto";
import { eq, foundRow, matching, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { createRandomCode } from "../../../_utils/random-code";
import { CERTIFICATE_CODE_LENGTH } from "../../../certificates/certificate-contract";
import { toSavedAnswer } from "../../lessons/_utils/own-answers";
import { excusePerson } from "../../required/excuse";
import { get } from "../ask-teams";
import { deleteAccount } from "../delete-account";
import { type TeamsWorld } from "../teams-world";
import { PRACTICE_TRIES } from "../tries/practice-tries";
import { DAYS_AGO } from "./fill-practice";
import { type FullRead } from "./full-read";
import { takeChapters } from "./month-reads";

/** A lesson marked wrong last week, one saved, a practice that comes back, and a mistake somebody told them of. */
async function fillOwn(world: TeamsWorld): Promise<Record<string, never>> {
  const { db: client, people, practice, refunds } = world;
  const { trainingId } = refunds;
  const { userId } = people.nina;
  const lesson = foundRow(refunds.lessons[0]);
  const lastWeek = addDays(new Date(), -DAYS_PER_WEEK);

  await client
    .insert(tables.teamsOwnAnswers)
    .values({
      ...toSavedAnswer({ answer: { kind: "check", optionId: "b" }, score: 0, verdict: "wrong" }),
      createdAt: lastWeek,
      id: randomUUID(),
      partId: world.partOf("nina"),
      stepId: foundRow(lesson.steps[1]).id,
      userId,
    });

  await client.insert(tables.teamsSavedLessons).values({ lessonId: lesson.id, trainingId, userId });

  await client.delete(tables.teamsWorks).where(eq(tables.teamsWorks.kind, "situation"));
  await client.delete(tables.practiceRuns).where(eq(tables.practiceRuns.userId, userId));

  await client
    .insert(tables.practiceRuns)
    .values({
      channel: "chat",
      createdAt: addDays(new Date(), -DAYS_AGO),
      endedAt: new Date(),
      ending: "theyLeft",
      page: {},
      result: { counts: true },
      situationId: practice.situationId,
      userId,
    });

  return {};
}

async function tellMistake({
  db: client,
  people,
  refunds,
}: TeamsWorld): Promise<{ noteId: string }> {
  const lesson = foundRow(refunds.lessons[0]);

  const { id: noteId } = foundRow(
    await client
      .insert(tables.teamsNotes)
      .values({
        answer: "Put right today.",
        answeredAt: new Date(),
        fromId: people.marcus.id,
        kind: "wrong",
        lessonId: lesson.id,
        stepId: foundRow(lesson.steps[1]).id,
        toId: people.nina.id,
        trainingId: refunds.trainingId,
        words: "It's 45 days now.",
      })
      .returning(),
  );

  return { noteId };
}

async function excuseNina(world: TeamsWorld): Promise<{ givenId: string }> {
  const workId = world.refunds.workOf("nina");

  await get(world, {
    capability: excusePerson,
    sent: { until: "2098-06-01", why: "On leave", workId },
  });

  return { givenId: workId };
}

const inOwnWorld = (input: FullRead["input"], more: Partial<FullRead> = {}): FullRead => ({
  input,
  isOwnWorld: true,
  ...more,
});

const asNina = inOwnWorld(fillOwn, { as: "nina" });

export const OWN_READS: Partial<Record<string, readonly FullRead[]>> = {
  listNotes: [
    inOwnWorld(
      async (world) => {
        await tellMistake(world);

        await world.db
          .update(tables.teamsNotes)
          .set({ answeredAt: null })
          .where(matching.teamsNotes({ kind: "wrong" }));

        return {};
      },
      { as: "nina" },
    ),
  ],
  readPracticeForModel: [
    inOwnWorld(PRACTICE_TRIES.seePracticeHint?.input ?? fillOwn, { as: "nina" }),
  ],
  searchOwn: [
    { as: "nina", input: () => ({ search: "e" }) },
    { as: "nina", input: () => ({ search: "torn" }) },
  ],
  seeCourse: [
    inOwnWorld(
      async (world) => {
        await world.db
          .update(tables.teamsTrainings)
          .set({ companyFacts: { words: { risks: "The back stairs, when it rains" } } })
          .where(eq(tables.teamsTrainings.id, world.refunds.trainingId));

        await world.db
          .update(tables.teamsAssignments)
          .set({ givenById: world.people.leo.id })
          .where(eq(tables.teamsAssignments.id, world.refunds.assignmentId));

        return excuseNina(world);
      },
      { as: "nina" },
    ),
  ],
  seeMyCourses: [asNina],
  seeNote: [inOwnWorld(tellMistake, { as: "nina" })],
  seeQuestionsToMe: [
    inOwnWorld(
      async ({ db: client, people }) => {
        await client
          .update(tables.teamsNotes)
          .set({ fromId: people.leo.id, showsName: true })
          .where(matching.teamsNotes({ kind: "question", toId: people.nina.id }));

        return {};
      },
      { as: "nina" },
    ),
  ],
  seeReturns: [asNina],
  seeToKeepRight: [
    inOwnWorld(
      async ({ db: client, people, refunds }) => {
        await client
          .update(tables.teamsTrainings)
          .set({ askKeeperOn: new Date("2026-01-08"), keeperId: people.nina.id })
          .where(eq(tables.teamsTrainings.id, refunds.trainingId));

        return { trainingId: refunds.trainingId };
      },
      { as: "nina" },
    ),
  ],
  seeToday: [
    asNina,
    inOwnWorld(takeChapters, { as: "nina" }),
    inOwnWorld(
      async ({ db: client, people }) => {
        await client
          .update(tables.teamsPeople)
          .set({ leavesOn: new Date("2099-01-08") })
          .where(eq(tables.teamsPeople.id, people.maya.id));

        await deleteAccount(people.victor.userId);
        return {};
      },
      { as: "maya" },
    ),
  ],
  seeWhatsLeft: [
    inOwnWorld(
      async ({ db: client, people, refunds }) => {
        const workId = refunds.workOf("marcus");
        const doneOn = new Date("2026-04-08");

        await client
          .insert(tables.teamsProofs)
          .values({
            code: createRandomCode(CERTIFICATE_CODE_LENGTH),
            doneOn,
            personId: people.marcus.id,
            personName: "Marcus Lee",
            source: "here",
            title: "Refunds after 30 days",
            workId,
          });

        await client
          .update(tables.teamsWorks)
          .set({ doneOn })
          .where(eq(tables.teamsWorks.id, workId));

        return { workId };
      },
      { as: "marcus" },
    ),
  ],
};
