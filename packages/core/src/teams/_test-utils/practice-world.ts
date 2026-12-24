import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { toColleagueCode } from "../../practice/colleague-code";
import { sofaArrivedTorn } from "../../practice/ready/sofa-arrived-torn";
import { pickScene } from "../../practice/scene";
import { type SystemDb } from "../access/system-db";
import { type Persona } from "./teams-world";

const PRACTICED_ON = new Date("2026-03-02");

/** The request of the one line each of Support said in their chat, and on their call. */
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
  const { id: assignmentId } = await db.teamsAssignment.create({
    data: { givenById: people.maya.id, kind: "situation", showOne: true, situationId },
  });

  const today = new Date();

  return db.teamsWork.createManyAndReturn({
    data: practiced.map((persona) => ({
      assignmentId,
      doneOn: today,
      kind: "situation" as const,
      personId: people[persona].id,
      practicedOn: today,
      situationId,
    })),
  });
}

/** One of everything a practice leaves behind, for each of Support. */
export async function makePractices({
  db,
  isAsked,
  people,
}: {
  db: SystemDb;
  /** Each of Support practiced something whose giver asked to see one. */
  isAsked: boolean;
  people: Record<Persona, { id: string; userId: string }>;
}) {
  const situation = await db.teamsSituation.create({
    data: {
      channels: ["phone", "chat"],
      isOpen: true,
      language: "en",
      page: sofaArrivedTorn.page,
      readyId: sofaArrivedTorn.id,
      state: "ready",
      title: sofaArrivedTorn.page.title,
    },
  });

  const practiced = ["leo", "marcus", "nina", "noah", "priya", "writer"] as const;
  const scene = pickScene({ page: sofaArrivedTorn.page, timesBefore: 0 });

  const runs = await db.practiceRun.createManyAndReturn({
    data: practiced.map((persona) => ({
      channel: "chat" as const,
      mood: 3,
      page: { isHard: false, language: "en", scene },
      situationId: situation.id,
      userId: people[persona].userId,
    })),
  });

  // Copies, so nothing that counts how often somebody practiced sees them.
  const byPhone = await db.practiceRun.createManyAndReturn({
    data: runs.map(({ id, userId }) => ({
      channel: "phone" as const,
      copiedFromId: id,
      endedAt: PRACTICED_ON,
      ending: "personLeft" as const,
      mood: 3,
      page: { isHard: false, language: "en", scene },
      situationId: situation.id,
      userId,
    })),
  });

  await db.practiceLine.createMany({
    data: [...runs, ...byPhone].flatMap(({ channel, id: runId, userId }) => [
      { mood: 3, position: 0, runId, side: "other" as const, userId, words: scene.opening },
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
  });

  const shown = await db.teamsShownPractice.createManyAndReturn({
    data: [...practiced, "carla" as const].map((persona) => ({
      personId: people[persona].id,
      situationId: situation.id,
      toId: persona === "carla" ? people.elena.id : people.leo.id,
      until: new Date("2099-01-01"),
      words: {
        how: "personLeft",
        lines: [{ side: "person", words: "When do you need it by?" }],
        other: scene.person.name,
        title: scene.title,
      },
    })),
  });

  const unwritten = await db.practiceRun.createManyAndReturn({
    data: practiced.map((persona) => ({
      channel: "chat" as const,
      endedAt: PRACTICED_ON,
      ending: "dropped" as const,
      page: {},
      userId: people[persona].userId,
    })),
  });

  const toDelete = await db.practiceRun.createManyAndReturn({
    data: practiced.map((persona) => ({
      channel: "chat" as const,
      endedAt: PRACTICED_ON,
      ending: "personLeft" as const,
      page: { isHard: false, language: "en", scene },
      situationId: situation.id,
      userId: people[persona].userId,
    })),
  });

  const withColleagues = await db.practiceRun.createManyAndReturn({
    data: practiced.map((persona) => ({
      channel: "colleague" as const,
      endedAt: PRACTICED_ON,
      ending: "personLeft" as const,
      mood: 3,
      page: { isHard: false, language: "en", scene, side: "play" },
      situationId: situation.id,
      userId: people[persona].userId,
    })),
  });

  // Somebody none of the others is, so everybody can try the same code.
  const invite = await db.practiceRun.create({
    data: {
      channel: "colleague",
      mood: 3,
      page: { isHard: false, language: "en", scene, side: "answer" },
      situationId: situation.id,
      userId: people.waiting.userId,
    },
  });

  const asked = isAsked
    ? await askToShow({ db, people, practiced, situationId: situation.id })
    : [];

  return {
    /** A situation open to everybody, and for each of Support a chat where they said one line. */
    practice: {
      askedWorkOf: (persona: Persona) =>
        asked.find(({ personId }) => personId === people[persona].id)?.id ?? "",
      /** What somebody waiting for a colleague shows them. */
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
    /** One practice each of Support chose to show Leo, and Carla to show Elena. */
    shownBy: (persona: Persona) =>
      shown.find(({ personId }) => personId === people[persona].id)?.id ?? "",
  };
}
