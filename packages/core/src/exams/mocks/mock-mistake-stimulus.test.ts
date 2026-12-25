import { gradeTypedAnswer } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { listeningContent, listeningSetFixture } from "@zoonk/testing/fixtures/listening";
import { choiceItemContent, itemSetFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { pickItemInMock } from "../../_test-utils/shown-choice";
import { thirdsMath, thirdsQuestion } from "../../library/items/_test-utils/math-problems";
import { mistakeListInputSchema } from "../../mistakes/contract";
import { listCurrentUserMistakes } from "../../mistakes/list-current-user-mistakes";
import { modelVerdict } from "./_test-utils/practice-sitting";
import { runningMock, scheduledMockSetup } from "./_test-utils/scheduled-mock";
import { finishAndSettle } from "./_test-utils/settle-handed-in";
import { startMock } from "./_test-utils/start-mock-block";
import { type MockAnswer } from "./mock-answer-contract";
import { saveMockAnswer } from "./save-mock-answer";

const CONTEXT = "A tree casts a 12 m shadow while a 2 m post casts a 3 m shadow.";

type SnapshotFormat = "multipleChoice" | "numeric" | "trueFalse" | "typed";

const VISUAL = {
  events: [
    { date: "09:00", detail: null, label: "Measure the post" },
    { date: "09:05", detail: null, label: "Measure the tree" },
  ],
  kind: "timeline" as const,
  title: "Shadow measurements",
};

function stimulusQuestion(format: SnapshotFormat) {
  const question = "What is the estimated height of the tree?";

  const support = {
    context: CONTEXT,
    image: { alt: "A tree and a post with their shadows", prompt: "Tree and post shadows" },
    visual: VISUAL,
  };

  if (format === "numeric") {
    return {
      context: "The pizza has {slices} equal slices.",
      entry: { kind: "number", places: null },
      math: thirdsMath,
      otherSolutions: [],
      question: thirdsQuestion,
    };
  }

  if (format === "trueFalse") {
    return {
      ...support,
      isTrue: true,
      misconception: "Confuses heights and shadows",
      reason: "The ratios are equal",
      statement: question,
    };
  }

  if (format === "typed") {
    return {
      ...support,
      acceptedAnswers: ["8 m"],
      keyPoints: ["Uses the right proportion"],
      question,
      sampleAnswer: "8 m",
    };
  }

  return { ...choiceItemContent(question), ...support };
}

async function wrongSnapshotAnswer({
  format,
  itemId,
  mockId,
}: {
  format: SnapshotFormat;
  itemId: string;
  mockId: string;
}): Promise<MockAnswer> {
  if (format === "numeric") {
    return { number: 0 };
  }

  if (format === "typed") {
    return { text: "12 m" };
  }

  return format === "multipleChoice"
    ? pickItemInMock({ itemId, mockId, right: false })
    : { isTrue: false };
}

async function showStimulus({
  format,
  mediaAssetId,
  setId,
}: {
  format: SnapshotFormat;
  mediaAssetId: string;
  setId: string;
}) {
  const { blockId, goal, user } = await scheduledMockSetup();
  await startMock({ blockId, input: {} });
  const started = await runningMock(blockId);
  const itemId = started.current?.questions[0]?.itemId;

  if (!itemId) {
    throw new Error("Expected the mock's first question");
  }

  await db
    .update(tables.items)
    .set({ content: stimulusQuestion(format), format, mediaAssetId, setId, setPosition: 0 })
    .where(eq(tables.items.id, itemId));

  const running = await runningMock(blockId);
  const shown = running.current?.questions.find((question) => question.itemId === itemId);

  if (!shown) {
    throw new Error("Expected the question with its stimulus");
  }

  return { blockId, format, goalId: goal.id, itemId, setId, shown, userId: user.id };
}

/** Misses the question and deletes its content: the mistake as saved, and as the notebook shows it. */
async function missThenDelete({
  blockId,
  format,
  goalId,
  itemId,
  setId,
  userId,
}: Awaited<ReturnType<typeof showStimulus>>) {
  await saveMockAnswer({
    blockId,
    input: {
      answer: await wrongSnapshotAnswer({ format, itemId, mockId: blockId }),
      durationMs: 30_000,
      flagged: false,
      itemId,
    },
  });

  await expect(finishAndSettle({ blockId, input: { timeZone: "UTC" } })).resolves.toMatchObject({
    status: "finished",
  });

  const saved = foundRow(await db.query.mistakes.findFirst({ where: { itemId, userId } }));

  await db.delete(tables.items).where(eq(tables.items.id, itemId));
  await db.delete(tables.itemSets).where(eq(tables.itemSets.id, setId));

  const notebook = await listCurrentUserMistakes(mistakeListInputSchema.parse({ goalId }));

  return {
    noted:
      notebook.status === "ready" &&
      notebook.mistakes.find((mistake) => mistake.id === saved.id)?.snapshot,
    saved: saved.snapshot,
  };
}

describe("a mock mistake's saved stimulus", () => {
  it.each(["multipleChoice", "trueFalse", "typed", "numeric"] as const)(
    "keeps a %s question's displayed stimulus and shared passage after content is deleted",
    async (format) => {
      freezeClock();
      vi.mocked(gradeTypedAnswer).mockResolvedValue(modelVerdict(false));

      const [picture, set] = await Promise.all([
        mediaAssetFixture({ height: 200, width: 300 }),
        itemSetFixture({
          content: { source: "A field notebook", text: CONTEXT, title: "Shadows" },
        }),
      ]);

      const sitting = await showStimulus({ format, mediaAssetId: picture.id, setId: set.id });
      const { shown } = sitting;

      const stimulus = {
        context: shown.context,
        ...(shown.image ? { image: shown.image } : {}),
        question: shown.question,
        set: {
          count: 1,
          id: set.id,
          kind: "text",
          listening: null,
          position: 0,
          source: "A field notebook",
          text: CONTEXT,
          title: "Shadows",
          visual: null,
        },
        ...(shown.visual ? { visual: shown.visual } : {}),
      };

      const { noted, saved } = await missThenDelete(sitting);

      expect(saved).toMatchObject(stimulus);
      expect(noted).toMatchObject(stimulus);
    },
  );

  it("keeps a recording mistake's revealed transcript while the running mock hides it", async () => {
    freezeClock();

    const [audio, picture] = await Promise.all([
      mediaAssetFixture({ durationMs: 3000, kind: "audio" }),
      mediaAssetFixture(),
    ]);

    const content = listeningContent({ uniqueLine: "My booking number is 1234." });
    const set = await listeningSetFixture({ content, mediaAssetId: audio.id });

    const sitting = await showStimulus({
      format: "multipleChoice",
      mediaAssetId: picture.id,
      setId: set.id,
    });

    expect(sitting.shown.set?.listening?.transcript).toBeNull();

    const transcript = content.script.turns.map((turn) => ({
      speaker: turn.speaker,
      text: turn.text,
    }));

    const support = { set: { listening: { audio: { url: audio.url }, transcript } } };
    const { noted, saved } = await missThenDelete(sitting);

    expect(saved).toMatchObject(support);
    expect(noted).toMatchObject(support);
  });
});
