import { prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";

type UnderstandingResult = Extract<
  Parameters<typeof prisma.goalUnderstanding.create>[0]["data"]["result"],
  Readonly<Record<string, unknown>>
>;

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

  const data = {
    generatedAt: new Date(),
    model: "test",
    promptVersion: "test",
    result: { ...result, cacheVersion: 2 },
  };

  return prisma.goalUnderstanding.upsert({
    create: { ...data, language, normalizedPrompt, userId },
    update: data,
    where: { userLanguagePrompt: { language, normalizedPrompt, userId } },
  });
}
