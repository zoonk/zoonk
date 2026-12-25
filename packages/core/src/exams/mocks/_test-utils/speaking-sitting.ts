import { randomUUID } from "node:crypto";
import { type MockExam, db, eq, foundRow, tables } from "@zoonk/db";
import { anotherLiveConversation } from "../../../language/conversations/_test-utils/live-call-fixture";
import { examSpeakingScenarioSchema } from "../../../language/conversations/conversation-contract";
import {
  getSpeakingFormat,
  listTaskCriteria,
} from "../../../language/exam-speaking/speaking-formats";

const DELE_B2 = getSpeakingFormat({ exam: "dele", level: "B2" });

/** Every criterion the task is rated on, so a whole paper's estimate can add up. */
function taskFeedback(task: string) {
  const criteria = DELE_B2 ? listTaskCriteria({ format: DELE_B2, task }) : [];

  return {
    brief: false,
    criteria: criteria.map((criterion) => ({
      bandHigh: 2,
      bandLow: 2,
      criterion: criterion.key,
      evidence: "Você disse «por un lado, el alquiler es caro».",
      tip: "Use «sin embargo» para contrastar.",
    })),
    focus: criteria[0]?.key ?? "coherence",
    heard: true,
    kind: "examSpeaking",
  };
}

function sittingConditions({ itemIds = [], sectionId }: { itemIds?: string[]; sectionId: string }) {
  return {
    day: null,
    examQuestions: null,
    fullLength: true,
    partialCredit: "allOrNothing",
    purpose: "practice",
    reused: 0,
    scoring: "raw",
    sections: [
      {
        essays: [],
        itemIds,
        minutes: 10,
        name: "Comprensión de lectura",
        questions: itemIds.length,
        routing: null,
      },
      {
        essays: [],
        itemIds: [],
        kind: "speaking",
        minutes: 20,
        name: "Expresión e interacción orales",
        questions: 0,
        routing: null,
        speakingSectionId: sectionId,
      },
    ],
    shape: { area: null, day: null, kind: "full" },
    startTime: null,
    timeZone: null,
    timedOutSections: [],
    wrongPenalty: 1,
  };
}

/** A sitting whose speaking part is the paper `sectionId`; a past `sectionStartedAt` with unanswered `itemIds` makes it one left to run out. */
export function speakingSittingFixture({
  itemIds,
  sectionId,
  sectionStartedAt = new Date(),
  status = "active",
  userId,
}: {
  itemIds?: string[];
  sectionId: string;
  sectionStartedAt?: Date;
  status?: MockExam["status"];
  userId: string;
}) {
  return db
    .insert(tables.mockExams)
    .values({
      conditions: sittingConditions({ itemIds, sectionId }),
      finishedAt: status === "finished" ? new Date() : null,
      sectionIndex: 1,
      sectionStartedAt,
      status,
      userId,
    })
    .returning()
    .then(foundRow);
}

/** A DELE B2 task (`t1` to `t3`) of the paper `sectionId`, graded, or still to call with `status: "ready"`. */
export async function examTaskCallFixture({
  sectionId = randomUUID(),
  status = "completed",
  task = "t1",
  userId,
}: {
  sectionId?: string;
  status?: "completed" | "ready";
  task?: string;
  userId: string;
}) {
  const call = await anotherLiveConversation({ kind: "examSpeaking", userId });
  const scenario = examSpeakingScenarioSchema.parse(call.scenario);

  return db
    .update(tables.languageConversations)
    .set({
      scenario: { ...scenario, examTask: { ...scenario.examTask, task } },
      sectionId,
      status,
      ...(status === "completed" && {
        endedAt: new Date(),
        feedback: taskFeedback(task),
        objectivesMet: ["Tarea 1"],
        spokenSeconds: 120,
      }),
    })
    .where(eq(tables.languageConversations.id, call.id))
    .returning()
    .then(foundRow);
}
