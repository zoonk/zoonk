import {
  type LanguageConversation,
  type LiveCallConnection,
  db,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { onTestFinished } from "vitest";

export const EXAM_TASK_PARTS = [
  { description: "Compare the two proposals", label: "Compare" },
  { description: "Say which one you prefer and why", label: "Choose" },
];

export async function liveCallFixture({
  kind = "practice",
  minutes = 2,
  plus = false,
}: { kind?: LanguageConversation["kind"]; minutes?: number; plus?: boolean } = {}) {
  const user = await userFixture();
  const conversation = await anotherLiveConversation({ kind, minutes, userId: user.id });

  if (plus) {
    await db
      .insert(tables.subscriptions)
      .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" });
  }

  onTestFinished(async () => {
    await db
      .delete(tables.liveCallConnections)
      .where(eq(tables.liveCallConnections.userId, user.id));
  });

  return { conversation, user };
}

export function anotherLiveConversation({
  kind = "practice",
  minutes = 2,
  userId,
}: {
  kind?: LanguageConversation["kind"];
  minutes?: number;
  userId: string;
}) {
  return db
    .insert(tables.languageConversations)
    .values({
      kind,
      language: "pt",
      level: kind === "examSpeaking" ? "B2" : "A2",
      minutes,
      scenario:
        kind === "examSpeaking"
          ? {
              ...RENTING_SCENARIO,
              examTask: {
                card: {
                  instructions: ["Compare las propuestas."],
                  photos: [],
                  prompts: ["Alquilar una habitación", "Compartir un piso"],
                  summary: "Compare the renting proposals.",
                  table: null,
                  text: null,
                },
                exam: "dele",
                level: "B2",
                task: "t1",
              },
              objectives: EXAM_TASK_PARTS,
            }
          : RENTING_SCENARIO,
      targetLanguage: kind === "examSpeaking" ? "es" : "en",
      titleSnapshot: RENTING_SCENARIO.title,
      userId,
    })
    .returning()
    .then(foundRow);
}

export function liveCallHistoryFixture({
  conversationId,
  userId,
  ...attrs
}: Partial<LiveCallConnection> & Pick<LiveCallConnection, "conversationId" | "userId">) {
  return db
    .insert(tables.liveCallConnections)
    .values({
      conversationId,
      costMicros: 0,
      createdAt: new Date(),
      deadlineAt: new Date(),
      endedAt: new Date(),
      heldSeconds: 0,
      state: "ended",
      userId,
      ...attrs,
    })
    .returning()
    .then(foundRow);
}
