import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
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

/** What an answer says of somebody else that nobody promised to tell this person. */
export function listLeaks({
  answer,
  persona,
  secrets,
}: {
  answer: unknown;
  persona: Persona;
  secrets: readonly Secret[];
}): string[] {
  const said = JSON.stringify(answer);

  return secrets
    .filter(
      ({ hears, of, text }) => of !== persona && !hears.includes(persona) && said.includes(text),
    )
    .map(({ what }) => `${persona} hears ${what}`);
}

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

/** Theirs alone: what they answered, drafted and practiced, how long it took and their own Zoonk. */
async function hideTheirOwn(hiding: Hiding): Promise<void> {
  const { of, say, world } = hiding;
  const { db: client, people, refunds } = world;
  const { userId } = people[of];
  const { hour, seconds } = OWN[of];
  const at = new Date(hour);
  const [lesson] = refunds.lessons;

  await db
    .update(tables.users)
    .set({ email: say("email") })
    .where(eq(tables.users.id, userId));

  await goalFixture({ title: say("goal"), userId });

  const part = foundRow(
    await client
      .insert(tables.teamsOwnParts)
      .values({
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
      })
      .returning(),
  );

  await client
    .insert(tables.teamsOwnAnswers)
    .values({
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
    });

  const run = foundRow(
    await client
      .insert(tables.practiceRuns)
      .values({
        channel: "chat",
        createdAt: at,
        endedAt: at,
        ending: "personLeft",
        page: {
          isHard: false,
          language: "en",
          scene: { ...scene, opening: say("own practice"), title: say("own practice") },
        },
        userId,
      })
      .returning(),
  );

  await client
    .insert(tables.practiceLines)
    .values({ mood: 3, position: 0, runId: run.id, side: "person", userId, words: say("line") });
}

/** What the company has of them, and what they sent to one person. */
async function hideRecords(hiding: Hiding, lead: Persona): Promise<void> {
  const { of, say, world } = hiding;
  const { db: client, people, refunds } = world;
  const { id: personId } = people[of];
  const { timeZone } = OWN[of];

  await client
    .update(tables.teamsPeople)
    .set({ email: say("email"), number: say("number"), timeZone })
    .where(eq(tables.teamsPeople.id, personId));

  await client
    .update(tables.teamsWorks)
    .set({ excusedUntil: new Date("2099-01-01"), excusedWhy: say("excuse") })
    .where(eq(tables.teamsWorks.id, workOf(hiding)));

  const task = foundRow(
    await client
      .insert(tables.teamsAssignments)
      .values({ kind: "task", words: say("task") })
      .returning(),
  );

  await client.insert(tables.teamsAssignmentTargets).values({ assignmentId: task.id, personId });
  await client.insert(tables.teamsWorks).values({ assignmentId: task.id, kind: "task", personId });

  const note = { fromId: personId, trainingId: refunds.trainingId };

  await client.insert(tables.teamsNotes).values([
    { ...note, kind: "question", toId: people.elena.id, words: say("question") },
    { ...note, kind: "wrong", toId: people.writer.id, words: say("wrong") },
    { ...note, kind: "feedback", words: say("feedback") },
  ]);

  await client
    .insert(tables.teamsShownPractices)
    .values({
      personId,
      toId: people[lead].id,
      until: new Date("2099-01-01"),
      words: { how: "personLeft", lines: [], person: scene.person, title: say("shown") },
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
    answer: [],
    draft: [],
    // The one they log in with, which whoever leads them is shown nowhere.
    email: ["maya", "victor"],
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
export async function markOtherCompany({ db: client }: TeamsWorld): Promise<Secret[]> {
  const text = `elsewhere-${randomUUID()}`;

  await Promise.all([
    client.update(tables.teamsAssignments).set({ words: text }),
    client.update(tables.teamsNotes).set({ words: text }),
    client.update(tables.teamsPeople).set({ name: text }),
    client.update(tables.teamsSituations).set({ title: text }),
    client.update(tables.teamsTrainings).set({ title: text }),
  ]);

  return [{ hears: [], of: null, text, what: "another company's" }];
}
