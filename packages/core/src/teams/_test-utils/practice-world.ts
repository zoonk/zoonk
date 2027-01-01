import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { type PracticePerson } from "@zoonk/ai/tasks/practice/practice-page";
import { type PracticeRun, foundRow, tables } from "@zoonk/db";
import { toColleagueCode } from "../../practice/colleague-code";
import { sofaArrivedTorn } from "../../practice/ready/sofa-arrived-torn";
import { pickScene } from "../../practice/scene";
import { type SystemDb } from "../access/system-db";
import { type Persona } from "./teams-world";

/** Somebody with both: a face we drew, and what a writer would say of them. */
export const DIANE: PracticePerson = {
  ...sofaArrivedTorn.page.person,
  look: { beard: false, glasses: true, hair: "curly", hairColor: "gray" },
};

const PRACTICED_ON = new Date("2026-03-02");

export const SAID_ID = "019b4d5e-7a10-7c3e-9f00-0000000000a1";

async function askToShow({
  db,
  people,
  practiced,
  situationId,
}: {
  db: SystemDb;
  people: Record<Persona, { id: string }>;
  practiced: readonly Persona[];
  situationId: string;
}) {
  const { id: assignmentId } = foundRow(
    await db
      .insert(tables.teamsAssignments)
      .values({ givenById: people.maya.id, kind: "situation", showOne: true, situationId })
      .returning(),
  );

  const today = new Date();

  return db
    .insert(tables.teamsWorks)
    .values(
      practiced.map((persona) => ({
        assignmentId,
        doneOn: today,
        kind: "situation",
        personId: people[persona].id,
        practicedOn: today,
        situationId,
      })),
    )
    .returning();
}

async function sayLines(
  db: SystemDb,
  { opening, runs }: { opening: string; runs: readonly PracticeRun[] },
): Promise<void> {
  await db
    .insert(tables.practiceLines)
    .values(
      runs.flatMap(({ channel, id: runId, userId }) => [
        { mood: 3, position: 0, runId, side: "other" as const, userId, words: opening },
        {
          marks: { ...NO_MARKS, asked: true, goalsMet: [0] },
          mood: 4,
          position: 1,
          requestId: SAID_ID,
          runId,
          side: "person" as const,
          userId,
          words: "When do you need it by?",
        },
        ...(channel === "phone"
          ? [
              {
                mood: 4,
                position: 2,
                runId,
                side: "other" as const,
                userId,
                words: "Well, it's... By Saturday.",
              },
            ]
          : []),
      ]),
    );
}

export async function makePractices({
  db,
  isAsked,
  people,
}: {
  db: SystemDb;
  isAsked: boolean;
  people: Record<Persona, { id: string; userId: string }>;
}) {
  const situation = foundRow(
    await db
      .insert(tables.teamsSituations)
      .values({
        channels: ["phone", "chat"],
        isOpen: true,
        language: "en",
        page: { ...sofaArrivedTorn.page, person: DIANE },
        readyId: sofaArrivedTorn.id,
        state: "ready",
        title: sofaArrivedTorn.page.title,
      })
      .returning(),
  );

  const practiced = ["leo", "marcus", "nina", "noah", "priya", "writer"] as const;
  const scene = pickScene({ page: { ...sofaArrivedTorn.page, person: DIANE }, timesBefore: 0 });

  const runs = await db
    .insert(tables.practiceRuns)
    .values(
      practiced.map((persona) => ({
        channel: "chat",
        mood: 3,
        page: { isHard: false, language: "en", scene },
        situationId: situation.id,
        userId: people[persona].userId,
      })),
    )
    .returning();

  // Copies, so nothing that counts how often somebody practiced sees them.
  const byPhone = await db
    .insert(tables.practiceRuns)
    .values(
      runs.map(({ id, userId }) => ({
        channel: "phone",
        copiedFromId: id,
        endedAt: PRACTICED_ON,
        ending: "personLeft",
        mood: 3,
        page: { isHard: false, language: "en", scene },
        situationId: situation.id,
        userId,
      })),
    )
    .returning();

  await sayLines(db, { opening: scene.opening, runs: [...runs, ...byPhone] });

  const shown = await db
    .insert(tables.teamsShownPractices)
    .values(
      [...practiced, "carla" as const].map((persona) => ({
        personId: people[persona].id,
        situationId: situation.id,
        toId: persona === "carla" ? people.elena.id : people.leo.id,
        until: new Date("2099-01-01"),
        words: {
          how: "personLeft",
          lines: [{ side: "person" as const, words: "When do you need it by?" }],
          person: scene.person,
          title: scene.title,
        },
      })),
    )
    .returning();

  const unwritten = await db
    .insert(tables.practiceRuns)
    .values(
      practiced.map((persona) => ({
        channel: "chat",
        endedAt: PRACTICED_ON,
        ending: "dropped",
        page: {},
        userId: people[persona].userId,
      })),
    )
    .returning();

  const toDelete = await db
    .insert(tables.practiceRuns)
    .values(
      practiced.map((persona) => ({
        channel: "chat",
        endedAt: PRACTICED_ON,
        ending: "personLeft",
        page: { isHard: false, language: "en", scene },
        situationId: situation.id,
        userId: people[persona].userId,
      })),
    )
    .returning();

  const withColleagues = await db
    .insert(tables.practiceRuns)
    .values(
      practiced.map((persona) => ({
        channel: "colleague",
        endedAt: PRACTICED_ON,
        ending: "personLeft",
        mood: 3,
        page: { isHard: false, language: "en", scene, side: "play" },
        situationId: situation.id,
        userId: people[persona].userId,
      })),
    )
    .returning();

  // Somebody none of the others is, so everybody can try the same code.
  const invite = foundRow(
    await db
      .insert(tables.practiceRuns)
      .values({
        channel: "colleague",
        mood: 3,
        page: { isHard: false, language: "en", scene, side: "answer" },
        situationId: situation.id,
        userId: people.waiting.userId,
      })
      .returning(),
  );

  const asked = isAsked
    ? await askToShow({ db, people, practiced, situationId: situation.id })
    : [];

  return {
    practice: {
      askedWorkOf: (persona: Persona) =>
        asked.find(({ personId }) => personId === people[persona].id)?.id ?? "",
      code: toColleagueCode(invite.id),
      colleagueRunOf: (persona: Persona) =>
        withColleagues.find(({ userId }) => userId === people[persona].userId)?.id ?? "",
      deletedRunOf: (persona: Persona) =>
        toDelete.find(({ userId }) => userId === people[persona].userId)?.id ?? "",
      phoneRunOf: (persona: Persona) =>
        byPhone.find(({ userId }) => userId === people[persona].userId)?.id ?? "",
      runOf: (persona: Persona) =>
        runs.find(({ userId }) => userId === people[persona].userId)?.id ?? "",
      situationId: situation.id,
      unwrittenRunOf: (persona: Persona) =>
        unwritten.find(({ userId }) => userId === people[persona].userId)?.id ?? "",
    },
    shownBy: (persona: Persona) =>
      shown.find(({ personId }) => personId === people[persona].id)?.id ?? "",
  };
}
