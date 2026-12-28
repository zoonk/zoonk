import { storePlainItems } from "@zoonk/core/library/items/create-items";
import { writeTestItems } from "@zoonk/core/library/items/write-skill-items";
import { type BankRequest, type CourseBatch } from "@zoonk/core/skill-tests/question-bank";
import { getWorkflowMetadata } from "workflow";
import { writeItemsWithDrawings } from "./item-drawings";
import { fillLanguageBatch } from "./language-test-questions";
import { runQuestionWriting } from "./question-writing-run";
import { checkItemKeysStep } from "./steps/item-keys-step";

type Input = BankRequest & { userId: string };

async function writeStep(input: Parameters<typeof writeTestItems>[0]) {
  "use step";
  return writeTestItems(input);
}

async function saveStep(input: Parameters<typeof storePlainItems>[0]) {
  "use step";
  return (await storePlainItems(input)).created.length;
}

async function fillPart({
  batch,
  userId,
  workflowRunId,
  scope,
}: {
  scope: string;
  batch: CourseBatch;
  userId: string;
  workflowRunId: string;
}) {
  const analytics = { contentScope: "shared" as const, distinctId: userId, traceId: workflowRunId };
  const input = { ...batch, analytics, count: batch.count + 2, workflowRunId };
  const first = await writeStep(input);

  const written = await writeItemsWithDrawings({
    first,
    writeDrawing: (drawing) => writeStep({ ...input, drawing }),
  });

  const { kept } = await checkItemKeysStep({
    analytics,
    heldFor: "test",
    items: written.items.filter((item) => item.format === "multipleChoice" && !item.image),
    language: first.language,
    optionCount: 4,
    wait: "soon",
  });

  return saveStep({
    field: scope,
    format: "multipleChoice",
    heldFor: "test",
    items: kept.slice(0, batch.count).map(({ item }) => item),
    language: first.language,
    optionCount: 4,
    provenance: written.provenance,
    skillId: batch.skillId,
  });
}

async function fillBatch(input: Parameters<typeof fillPart>[0]): Promise<number> {
  const size = 10;
  const { count } = input.batch;

  const saved = await fillPart({
    ...input,
    batch: { ...input.batch, count: Math.min(size, count) },
  });

  if (count <= size) {
    return saved;
  }

  return saved + (await fillBatch({ ...input, batch: { ...input.batch, count: count - size } }));
}
export async function skillTestBankWorkflow({ batches, languageBatches, scope, userId }: Input) {
  "use workflow";
  const { workflowRunId } = getWorkflowMetadata();

  return runQuestionWriting({
    steps: { ready: "testOutQuestionsReady", write: "writeTestOutQuestions" },
    write: async () => {
      const counts = await Promise.all([
        ...batches.map((batch) => fillBatch({ batch, scope, userId, workflowRunId })),
        ...languageBatches.map((batch) =>
          fillLanguageBatch({ batch, scope, userId, workflowRunId }),
        ),
      ]);

      return counts.some(Boolean) ? "written" : "failed";
    },
  });
}
