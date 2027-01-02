import { storePlainItems } from "@zoonk/core/library/items/create-items";
import { type ItemSources } from "@zoonk/core/library/items/item-sources";
import { loadTestSkill } from "@zoonk/core/library/items/load-test-skill";
import { writeTestItems } from "@zoonk/core/library/items/write-skill-items";
import { payForBank } from "@zoonk/core/skill-tests/bank-spend";
import { type BankRequest, type CourseBatch } from "@zoonk/core/skill-tests/question-bank";
import { checkTestTasks, saveTestTasks, writeTestTasks } from "@zoonk/core/skill-tests/test-tasks";
import { getWorkflowMetadata } from "workflow";
import { settle } from "../_shared/workflow-report";
import { writeItemsWithDrawings } from "./item-drawings";
import { fillLanguageBatch } from "./language-test-questions";
import { runQuestionWriting } from "./question-writing-run";
import { readItemSources } from "./read-item-sources";
import { checkItemKeysStep } from "./steps/item-keys-step";

type Input = BankRequest & { userId: string };

async function payForBankStep(input: Parameters<typeof payForBank>[0]) {
  "use step";
  return payForBank(input);
}

async function loadTestSkillStep(skillId: string) {
  "use step";
  return (await loadTestSkill(skillId)).skill;
}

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
  sources,
}: {
  scope: string;
  sources: ItemSources;
  batch: CourseBatch;
  userId: string;
  workflowRunId: string;
}) {
  const analytics = { contentScope: "shared" as const, distinctId: userId, traceId: workflowRunId };
  const input = { ...batch, analytics, count: batch.count + 2, sources, workflowRunId };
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
    sources,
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
    source: sources.source,
  });
}

type Part = Parameters<typeof fillPart>[0];

async function fillChoices(input: Part): Promise<number> {
  const size = 10;
  const { count } = input.batch;

  if (count <= 0) {
    return 0;
  }

  const saved = await fillPart({
    ...input,
    batch: { ...input.batch, count: Math.min(size, count) },
  });

  if (count <= size) {
    return saved;
  }

  return saved + (await fillChoices({ ...input, batch: { ...input.batch, count: count - size } }));
}

async function writeTasksStep(input: Parameters<typeof writeTestTasks>[0]) {
  "use step";
  return writeTestTasks(input);
}

async function checkTasksStep(input: Parameters<typeof checkTestTasks>[0]) {
  "use step";
  return checkTestTasks(input);
}

async function saveTasksStep(input: Parameters<typeof saveTestTasks>[0]) {
  "use step";
  return saveTestTasks(input);
}

async function fillTasks(input: Part, count: number): Promise<number> {
  if (count <= 0) {
    return 0;
  }

  const { batch, scope, sources, userId, workflowRunId } = input;
  const { level, skillId } = batch;
  const analytics = { contentScope: "shared" as const, distinctId: userId, traceId: workflowRunId };
  const size = Math.min(count, 10);

  const { items, language, provenance } = await writeTasksStep({
    analytics,
    count: size + 2,
    level,
    skillId,
    sources,
  });

  const checked = await checkTasksStep({ analytics, items, language, sources });

  const saved = await saveTasksStep({
    items: checked.slice(0, size),
    language,
    provenance,
    scope,
    skillId,
    source: sources.source,
  });

  return saved + (await fillTasks(input, count - size));
}

async function fillBatch(request: Omit<Part, "sources">) {
  const { batch, scope, userId, workflowRunId } = request;

  const sources = await readItemSources({
    analytics: { distinctId: userId },
    skills: [await loadTestSkillStep(batch.skillId)],
    wait: "soon",
    workflowRunId,
  });

  const input = { ...request, sources };
  const needed = batch.count - batch.choices;
  const tasks = await fillTasks(input, needed);
  const choices = await fillChoices({ ...input, batch: { ...batch, count: batch.choices } });

  const fallback = await fillChoices({
    ...input,
    batch: { ...batch, count: needed - tasks },
    scope: `${scope}:fallback`,
  });

  return tasks + choices + fallback;
}

export async function skillTestBankWorkflow({
  batches,
  languageBatches,
  scope,
  reservationId,
  userId,
}: Input) {
  "use workflow";
  const { workflowRunId } = getWorkflowMetadata();

  return runQuestionWriting({
    steps: { ready: "testOutQuestionsReady", write: "writeTestOutQuestions" },
    write: async () => {
      if (!(await payForBankStep({ reservationId, userId, workflowRunId }))) {
        return "failed";
      }

      const counts = await settle("fillSkillTestBatch", [
        ...batches.map((batch) => fillBatch({ batch, scope, userId, workflowRunId })),
        ...languageBatches.map((batch) =>
          fillLanguageBatch({ batch, scope, userId, workflowRunId }),
        ),
      ]);

      return counts.some((count) => count.status === "fulfilled" && count.value > 0)
        ? "written"
        : "failed";
    },
  });
}
