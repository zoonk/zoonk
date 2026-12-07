import { prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";

type UnderstandingResult = Parameters<typeof prisma.goalUnderstanding.create>[0]["data"]["result"];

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

  return prisma.goalUnderstanding.upsert({
    create: { ...data, language, normalizedPrompt, userId },
    update: data,
    where: { userLanguagePrompt: { language, normalizedPrompt, userId } },
  });
}
