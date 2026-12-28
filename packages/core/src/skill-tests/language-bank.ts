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

type Entry = {
  question: Part["questions"][number];
  provenance: Part["provenance"];
  scenario?: Awaited<ReturnType<typeof writeTestScenario>>;
};

export async function saveLanguageQuestions({
  batch,
  entries,
  scope,
}: {
  batch: LanguageBatch;
  entries: Entry[];
  scope: string;
}) {
  const first = entries[0];

  if (!first) {
    return 0;
  }

  const { skillId, language, targetLanguage, level, mode } = batch;
  const identityKey = `test:${scope}:${mode}`;
  const listening = mode === "listening";
  const key = (text: string) => getSpeechClipKey({ language: targetLanguage, text });

  const assets = listening
    ? await db.query.mediaAssets.findMany({
        columns: { id: true, reuseKey: true },
        where: { reuseKey: { in: entries.map(({ question }) => key(question.passage)) } },
      })
    : [];

  const media = new Map(assets.map((asset) => [asset.reuseKey, asset.id]));

  const pairs = entries.flatMap(({ question, provenance, scenario }) => {
    const mediaAssetId = listening ? media.get(key(question.passage)) : null;

    if (listening && !mediaAssetId) {
      return [];
    }

    const id = getHashedUuid(`${identityKey}:${question.passage.trim()}`);
    const setId = getHashedUuid(`set:${id}`);
    const shared = { language, ...toProvenanceData(provenance), heldFor: "test" as const };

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

    const options = question.options.map((text, index) => ({
      isCorrect: index === question.answerIndex,
      misconception: null,
      reason: "",
      text,
    }));

    const set: typeof tables.itemSets.$inferInsert = {
      ...shared,
      content,
      id: setId,
      kind: listening ? "audio" : "text",
      mediaAssetId,
    };

    const item: typeof tables.items.$inferInsert = {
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
      id,
      setId,
      setPosition: 0,
      skillId,
    };

    return [{ item, set }];
  });

  if (pairs.length === 0) {
    return 0;
  }

  return db.transaction(async (tx) => {
    await tx
      .insert(tables.skills)
      .values({
        ...toProvenanceData(first.provenance),
        cefrLevel: level,
        description: level,
        id: skillId,
        identityKey,
        language,
        name: mode,
        normalizedName: mode,
        targetLanguage,
      })
      .onConflictDoNothing();

    await tx
      .insert(tables.itemSets)
      .values(pairs.map((pair) => pair.set))
      .onConflictDoNothing({ target: tables.itemSets.id });

    const created = await tx
      .insert(tables.items)
      .values(pairs.map((pair) => pair.item))
      .onConflictDoNothing({ target: tables.items.id })
      .returning({ id: tables.items.id });

    return created.length;
  });
}
