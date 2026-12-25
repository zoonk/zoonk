import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { sofaArrivedTorn } from "../../practice/ready/sofa-arrived-torn";
import { pickScene } from "../../practice/scene";
import { toSavedAnswer } from "../lessons/_utils/own-answers";
import { type Persona, type TeamsWorld } from "./teams-world";

export type Secret = { hears: readonly Persona[]; of: Persona; text: string; what: string };

/** Told apart by an hour, a clock and a time spent that nothing else here has. */
const OWN = {
  carla: { hour: "2026-04-07T04:44:44.444Z", seconds: 7_654_322, timeZone: "Pacific/Apia" },
  nina: { hour: "2026-04-07T03:33:33.333Z", seconds: 7_654_321, timeZone: "Pacific/Chatham" },
} as const;

/**
 * One of each thing there is of somebody, in words found nowhere else, and who may hear it, by hand: from
 * `what-company-sees.ts`, or from `AGENTS.md` where that says nothing. Nobody hears it without a `lead`, as at
 * another company.
 */
export async function hideSecrets(
  world: TeamsWorld,
  { lead, of }: { lead: Persona | null; of: "carla" | "nina" },
): Promise<Secret[]> {
  const { db, lifting, people, refunds } = world;
  const { id: personId, userId } = people[of];
  const mark = randomUUID();
  const say = (what: string) => `${what} ${mark}`;

  const { hour, seconds, timeZone } = OWN[of];
  const workId = (of === "nina" ? refunds : lifting).workOf(of);
  const at = new Date(hour);
  const [lesson] = refunds.lessons;
  const stepId = lesson?.steps[1]?.id ?? "";
  const scene = pickScene({ page: sofaArrivedTorn.page, timesBefore: 0 });

  await prisma.user.update({ data: { email: `account-${mark}@x.test` }, where: { id: userId } });
  await goalFixture({ title: say("goal"), userId });

  await db.teamsPerson.updateMany({
    data: { email: `work-${mark}@x.test`, number: say("number"), timeZone },
    where: { id: personId },
  });

  await db.teamsWork.updateMany({
    data: { excusedUntil: new Date("2099-01-01"), excusedWhy: say("excuse") },
    where: { id: workId },
  });

  const part = await db.teamsOwnPart.create({
    data: {
      createdAt: at,
      language: "en",
      lastSeenAt: at,
      lessonId: lesson?.id ?? "",
      lessonVersion: 1,
      place: { draft: say("draft") },
      position: 0,
      seconds,
      trainingId: refunds.trainingId,
      userId,
      workId,
    },
  });

  await db.teamsOwnAnswer.create({
    data: {
      ...toSavedAnswer({
        answer: { kind: "typedAnswer", text: say("answer") },
        score: 0,
        verdict: "wrong",
      }),
      createdAt: at,
      id: randomUUID(),
      partId: part.id,
      stepId,
      userId,
    },
  });

  const run = await db.practiceRun.create({
    data: {
      channel: "chat",
      createdAt: at,
      endedAt: at,
      ending: "personLeft",
      page: { isHard: false, language: "en", scene: { ...scene, title: say("own practice") } },
      userId,
    },
  });

  await db.practiceLine.create({
    data: { mood: 3, position: 0, runId: run.id, side: "person", userId, words: say("line") },
  });

  const task = await db.teamsAssignment.create({ data: { kind: "task", words: say("task") } });

  await db.teamsAssignmentTarget.create({ data: { assignmentId: task.id, personId } });
  await db.teamsWork.create({ data: { assignmentId: task.id, kind: "task", personId } });

  const note = { fromId: personId, trainingId: refunds.trainingId };

  await db.teamsNote.createMany({
    data: [
      { ...note, kind: "question", toId: people.elena.id, words: say("question") },
      { ...note, kind: "wrong", toId: people.writer.id, words: say("wrong") },
      { ...note, kind: "feedback", words: say("feedback") },
    ],
  });

  await db.teamsShownPractice.create({
    data: {
      personId,
      toId: people[lead ?? "leo"].id,
      until: new Date("2099-01-01"),
      words: { how: "personLeft", lines: [], other: scene.person.name, title: say("shown") },
    },
  });

  const records = lead ? [lead, "maya" as const, "victor" as const] : [];

  const hears: Partial<Record<string, readonly Persona[]>> = {
    excuse: records,
    number: records,
    question: lead ? ["elena"] : [],
    shown: lead ? [lead] : [],
    task: records,
    wrong: lead ? ["writer"] : [],
  };

  const said = [
    "answer",
    "draft",
    "excuse",
    "feedback",
    "goal",
    "line",
    "number",
    "own practice",
    "question",
    "shown",
    "task",
    "wrong",
  ].map((what) => ({ text: say(what), what }));

  return [
    ...said,
    { text: `account-${mark}`, what: "account" },
    { text: `work-${mark}`, what: "email" },
    { text: hour, what: "hour" },
    // As JSON has a number, since the digits alone could be part of an id.
    { text: `:${seconds}`, what: "seconds" },
    { text: timeZone, what: "clock" },
  ].map(({ text, what }) => ({ hears: hears[what] ?? [], of, text, what: `${of}'s ${what}` }));
}
