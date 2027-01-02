import {
  type LanguageConversation,
  type LiveCallConnection,
  db,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { RENTING_SCENARIO, languageConversationFixture } from "@zoonk/testing/fixtures/language";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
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
    await subscriptionFixture({ referenceId: user.id });
  }

  onTestFinished(async () => {
    await db
      .delete(tables.liveCallConnections)
      .where(eq(tables.liveCallConnections.userId, user.id));
  });

  return { conversation, user };
}

/** A Spanish call of one of their goals. */
export async function goalCallFixture({
  goalId,
  ...call
}: Parameters<typeof anotherLiveConversation>[0] & { goalId: string }) {
  const made = await anotherLiveConversation(call);

  await db
    .update(tables.languageConversations)
    .set({ goalId, targetLanguage: "es" })
    .where(eq(tables.languageConversations.id, made.id));

  return made;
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
  return languageConversationFixture({
    kind,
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
    userId,
  });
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
