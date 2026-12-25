import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { sofaArrivedTorn } from "../../practice/ready/sofa-arrived-torn";
import { pickScene } from "../../practice/scene";
import { toSavedAnswer } from "../lessons/_utils/own-answers";
import { type Persona, type TeamsWorld } from "./teams-world";

export type Secret = {
  hears: readonly Persona[];
  /** Null at another company, whose people are nobody here. */
  of: Persona | null;
  text: string;
  what: string;
};

/** Told apart by an hour, a clock and a time spent that nothing else here has. */
const OWN = {
  carla: { hour: "2026-04-07T04:44:44.444Z", seconds: 7_654_322, timeZone: "Pacific/Apia" },
  nina: { hour: "2026-04-07T03:33:33.333Z", seconds: 7_654_321, timeZone: "Pacific/Chatham" },
} as const;

type Of = keyof typeof OWN;
type Hiding = { of: Of; say: (what: string) => string; world: TeamsWorld };

const scene = pickScene({ page: sofaArrivedTorn.page, timesBefore: 0 });

function workOf({ of, world: { lifting, refunds } }: Hiding): string {
  return (of === "nina" ? refunds : lifting).workOf(of);
}

/** Theirs alone: what they answered, drafted and practiced, how long it took, their account and their own Zoonk. */
async function hideTheirOwn(hiding: Hiding): Promise<void> {
  const { of, say, world } = hiding;
  const { db, people, refunds } = world;
  const { userId } = people[of];
  const { hour, seconds } = OWN[of];
  const at = new Date(hour);
  const [lesson] = refunds.lessons;

  await prisma.user.update({ data: { email: say("account") }, where: { id: userId } });
  await goalFixture({ title: say("goal"), userId });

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
      workId: workOf(hiding),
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
      stepId: lesson?.steps[1]?.id ?? "",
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
}

/** What the company has of them, and what they sent to one person. */
async function hideRecords(hiding: Hiding, lead: Persona): Promise<void> {
  const { of, say, world } = hiding;
  const { db, people, refunds } = world;
  const { id: personId } = people[of];
  const { timeZone } = OWN[of];

  await db.teamsPerson.updateMany({
    data: { email: say("email"), number: say("number"), timeZone },
    where: { id: personId },
  });

  await db.teamsWork.updateMany({
    data: { excusedUntil: new Date("2099-01-01"), excusedWhy: say("excuse") },
    where: { id: workOf(hiding) },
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
      toId: people[lead].id,
      until: new Date("2099-01-01"),
      words: { how: "personLeft", lines: [], other: scene.person.name, title: say("shown") },
    },
  });
}

/**
 * One of each thing there is of somebody, in words found nowhere else, and who may hear it, by hand: from
 * `what-company-sees.ts`, or from `AGENTS.md` where that says nothing.
 */
export async function hideSecrets(
  world: TeamsWorld,
  { lead, of }: { lead: Persona; of: Of },
): Promise<Secret[]> {
  const mark = randomUUID();
  const say = (what: string) => `${what}-${mark}@x.test`;
  const hiding = { of, say, world };

  await hideTheirOwn(hiding);
  await hideRecords(hiding, lead);

  const records = [lead, "maya", "victor"] as const;

  const hears: Record<string, readonly Persona[]> = {
    account: [],
    answer: [],
    draft: [],
    email: [],
    excuse: records,
    feedback: [],
    goal: [],
    line: [],
    number: records,
    "own practice": [],
    question: ["elena"],
    shown: [lead],
    task: records,
    wrong: ["writer"],
  };

  const { hour, seconds, timeZone } = OWN[of];

  return [
    ...Object.entries(hears).map(([what, who]) => ({ hears: who, text: say(what), what })),
    { hears: [], text: timeZone, what: "clock" },
    { hears: [], text: hour, what: "hour" },
    // As JSON has a number, since the digits alone could be part of an id.
    { hears: [], text: `:${seconds}`, what: "seconds" },
  ].map(({ what, ...secret }) => ({ ...secret, of, what: `${of}'s ${what}` }));
}

/** Both companies call people, teams and courses the same, so whatever comes from the other one has to say so. */
export async function markOtherCompany({ db }: TeamsWorld): Promise<Secret[]> {
  const text = `elsewhere-${randomUUID()}`;
  const everyRow = { where: {} };

  await Promise.all([
    db.teamsAssignment.updateMany({ data: { words: text }, ...everyRow }),
    db.teamsNote.updateMany({ data: { words: text }, ...everyRow }),
    db.teamsPerson.updateMany({ data: { name: text }, ...everyRow }),
    db.teamsSituation.updateMany({ data: { title: text }, ...everyRow }),
    db.teamsTraining.updateMany({ data: { title: text }, ...everyRow }),
  ]);

  return [{ hears: [], of: null, text, what: "another company's" }];
}
