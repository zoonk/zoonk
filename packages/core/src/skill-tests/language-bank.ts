import "server-only";
import { generateConversationScenario } from "@zoonk/ai/tasks/language/conversation-scenario";
import { db, foundRow, tables } from "@zoonk/db";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { TTS_VOICES } from "@zoonk/utils/languages";
import { getSpeechClipKey } from "../audio/speech-clip-key";
import { type writeLevelTestBankPart } from "../language/level-test/write-level-test-bank";
import { toProvenanceData } from "../library/_utils/library-rows";
import { type LanguageBatch } from "./question-bank";

type Part = Pick<Awaited<ReturnType<typeof writeLevelTestBankPart>>, "questions" | "provenance">;
export async function writeTestScenario({
  batch,
  passage,
  userId,
  workflowRunId,
}: {
  batch: LanguageBatch;
  passage: string;
  userId: string;
  workflowRunId: string;
}) {
  const { data } = await generateConversationScenario({
    analytics: { contentScope: "shared", distinctId: userId, traceId: workflowRunId },
    learnerLanguage: batch.language,
    level: batch.level,
    situation: `Discuss a new problem and agree on a solution at this level. Use this only as a theme: ${passage}`,
    targetLanguage: batch.targetLanguage,
  });

  return { ...data, hintPairs: [], hints: [] };
}

export async function saveLanguageQuestions({
  batch,
  part,
  scope,
  scenario,
}: {
  batch: LanguageBatch;
  part: Part;
  scope: string;
  scenario?: Awaited<ReturnType<typeof writeTestScenario>>;
}) {
  const { skillId, language, targetLanguage, level, mode } = batch;
  const shared = { language, ...toProvenanceData(part.provenance) };
  const identityKey = `test:${scope}:${mode}`;
  const listening = mode === "listening";

  return db.transaction(async (tx) => {
    await tx
      .insert(tables.skills)
      .values({
        ...shared,
        cefrLevel: level,
        description: level,
        id: skillId,
        identityKey,
        name: mode,
        normalizedName: mode,
        targetLanguage,
      })
      .onConflictDoNothing();

    const saved = await Promise.all(
      part.questions.map(async (question) => {
        const id = getHashedUuid(`${identityKey}:${question.passage.trim()}`);

        if (await tx.query.items.findFirst({ columns: { id: true }, where: { id } })) {
          return 0;
        }

        const asset = listening
          ? await tx.query.mediaAssets.findFirst({
              columns: { id: true },
              where: {
                reuseKey: getSpeechClipKey({ language: targetLanguage, text: question.passage }),
              },
            })
          : null;

        if (listening && !asset) {
          return 0;
        }

        const content = listening
          ? {
              plays: 2,
              script: {
                speakers: [
                  { accent: "", gender: "female", key: "voice", label: "", voice: TTS_VOICES[0] },
                ],
                turns: [{ speaker: "voice", text: question.passage }],
              },
              scriptLanguage: targetLanguage,
              task: null,
              title: null,
            }
          : { source: null, text: question.passage, title: null };

        const set = foundRow(
          await tx
            .insert(tables.itemSets)
            .values({
              ...shared,
              content,
              heldFor: "test",
              kind: listening ? "audio" : "text",
              mediaAssetId: asset?.id,
            })
            .returning({ id: tables.itemSets.id }),
        );

        const options = question.options.map((text, index) => ({
          isCorrect: index === question.answerIndex,
          misconception: null,
          reason: "",
          text,
        }));

        await tx
          .insert(tables.items)
          .values({
            ...shared,
            content: {
              context: null,
              fixedOrder: false,
              image: null,
              options,
              question: question.question,
              ...(listening
                ? { scenario: foundRow(scenario) }
                : { writingPrompt: foundRow(question.writingPrompt) }),
              select: 1,
              visual: null,
            },
            field: scope,
            format: "multipleChoice",
            heldFor: "test",
            id,
            setId: set.id,
            setPosition: 0,
            skillId,
          });

        return 1;
      }),
    );

    return saved.filter(Boolean).length;
  });
}
