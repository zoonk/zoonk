import { randomUUID } from "node:crypto";
import { type OnboardingDraft, db, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type FixtureAttrs } from "./_utils/fixture-attrs";

function learnUnderstanding(prompt: string): object {
  return {
    goals: [
      {
        draft: {
          details: { subject: "Quantum physics" },
          kind: "learn",
          language: "en",
          prompt,
          title: "Understand quantum physics",
        },
        examDates: [],
      },
    ],
    schedule: { dailyMinutes: 15, studyDays: null, studyTime: null, studyTimeNote: null },
    status: "goals",
  };
}

function withGoalOnboardingId({ goal, id }: { goal: unknown; id: string }): unknown {
  if (!isJsonObject(goal) || !isJsonObject(goal.draft)) {
    return goal;
  }

  const details = isJsonObject(goal.draft.details) ? goal.draft.details : {};

  return {
    subjectIsDiscipline: false,
    ...goal,
    draft: { ...goal.draft, details: { ...details, onboardingId: id } },
  };
}

function withOnboardingId({ id, understanding }: { id: string; understanding: object }): object {
  if (!isJsonObject(understanding) || !Array.isArray(understanding.goals)) {
    return understanding;
  }

  return {
    ...understanding,
    goals: understanding.goals.map((goal: unknown) => withGoalOnboardingId({ goal, id })),
  };
}

export async function onboardingDraftFixture({
  understanding,
  ...attrs
}: FixtureAttrs<OnboardingDraft, "clarifications" | "understanding"> &
  Pick<OnboardingDraft, "userId">) {
  const id = attrs.id ?? randomUUID();
  const prompt = attrs.prompt ?? "Understand quantum physics";
  const status = attrs.status ?? "understood";
  const card = understanding ?? learnUnderstanding(prompt);

  return db
    .insert(tables.onboardingDrafts)
    .values({
      language: "en",
      timeZone: "UTC",
      ...attrs,
      id,
      prompt,
      status,
      understanding:
        status === "understood" ? withOnboardingId({ id, understanding: card }) : undefined,
    })
    .returning()
    .then(foundRow);
}
