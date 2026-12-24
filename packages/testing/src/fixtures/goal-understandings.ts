import { type NewRow, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";

type UnderstandingResult = NewRow<"GoalUnderstanding">["result"];

export async function goalUnderstandingFixture({
  goal,
  language = "en",
  result,
  userId,
}: {
  goal: string;
  language?: string;
  result: UnderstandingResult;
  userId: string;
}) {
  const normalizedPrompt = normalizeString(goal);

  const data = { generatedAt: new Date(), model: "test", promptVersion: "test", result };

  return prisma.orm.public.GoalUnderstanding.upsert({
    conflictOn: ["userId", "language", "normalizedPrompt"],
    create: { ...data, language, normalizedPrompt, userId },
    update: data,
  });
}
