import { randomUUID } from "node:crypto";
import { type SchoolClass } from "@zoonk/ai/tasks/schools/school-class-schema";
import { tables } from "@zoonk/db";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { type TeachingPlan } from "../../library/official-units/school-unit-contract";
import { changeSharedLibrary } from "../access/shared-library";
import { addPlanVersion } from "../library/add-plan-version";
import { type PlanContent } from "../library/plan-content";
import { storeWritingTask } from "../library/store-writing-task";
import { loadTestCurriculum } from "./test-curriculum";

const MINUTES = { activity: 25, check: 8, discuss: 6, practice: 12, start: 5 } as const;

function step(kind: SchoolClass["steps"][number]["kind"]) {
  return {
    board: `Board of ${kind}`,
    do: `Do ${kind}.`,
    kind,
    minutes: MINUTES[kind],
    say: null,
    title: `The ${kind}`,
    watch: "Hands go up.",
  };
}

const CLASS: SchoolClass = {
  activity: {
    answer: "They match.",
    groupSize: 2,
    groups: "One folds, the other marks.",
    prepare: null,
    question: "What matches?",
    safety: null,
    steps: ["Fold the strip.", "Compare."],
    title: "Fold and compare",
    trouble: "The strip tears.",
  },
  ahead: "Try eighths.",
  behind: "Fold the first one for them.",
  bring: [
    { thing: "Chalk", who: "class" },
    { thing: "1 paper strip", who: "pair" },
  ],
  goal: "Say which of two folds is bigger.",
  mistakes: [{ ask: "Which is longer?", noticed: "Half is.", seen: "1/4 is more than 1/2." }],
  rooms: { projector: [], tablets: [{ change: "Do the lesson.", step: 3 }] },
  steps: [step("start"), step("activity"), step("practice"), step("check")],
  title: "Same size",
};

const CONTENT: PlanContent = {
  atHome: { ask: "Which piece is bigger?", do: "Cut one bread roll in 2 and another in 4." },
  check: [
    {
      board: null,
      figure: null,
      options: [
        { isCorrect: true, shows: "Compares the folds.", text: "One half" },
        { isCorrect: false, shows: "Counts the parts.", text: "One quarter" },
      ],
      parts: [1],
      question: "Which is bigger?",
    },
  ],
  icons: [],
  minutes: 50,
  plan: CLASS,
  sources: [],
  worksheet: {
    exercises: [
      {
        answer: "Two of the six pieces.",
        figure: null,
        items: [],
        parts: [1],
        room: "lines",
        text: "Shade a third of the strip.",
        watch: "Shades three pieces.",
      },
    ],
    title: "Which is bigger?",
  },
};

const CHECKS = {
  findings: [],
  fixes: 0,
  models: ["test"],
  parts: [],
  proofs: [],
  status: "ready",
} satisfies Pick<TeachingPlan, "findings" | "fixes" | "models" | "parts" | "proofs" | "status">;

/** One more version of an item's plan, such as one that's better, or one that puts a mistake right. */
export function writePlan({
  content,
  corrects = [],
  itemId,
  language = "en",
  status = "ready",
}: {
  content?: Partial<PlanContent>;
  corrects?: { from: string; to: string }[];
  itemId: string;
  language?: string;
  status?: "ready" | "stopped";
}): Promise<string> {
  return changeSharedLibrary((db) =>
    addPlanVersion({
      checks: { ...CHECKS, corrects, status },
      content: { ...CONTENT, ...content },
      db,
      place: { itemIds: [itemId], language, stage: "youngTeens" },
      written: { model: "test", promptVersion: "test", runId: randomUUID() },
    }),
  );
}

/** Something to write for an item, as its readers let it through. */
function writeTask(itemId: string) {
  return storeWritingTask({
    itemId,
    task: {
      findings: [],
      fixes: 0,
      kind: "opinion",
      language: "en",
      models: ["test"],
      request: "Write to the principal and say which plan you’d choose.",
      stage: "youngTeens",
      status: "ready",
      texts: [
        {
          author: null,
          source: null,
          text: "Two classes tried it for three weeks.",
          textId: null,
          title: "What they tried",
        },
      ],
      title: "One recess or two?",
    },
  });
}

/** One question of the bank on an item, for the age the test class is. */
async function writeQuestion({ itemId, question }: { itemId: string; question: string }) {
  const { id: skillId } = await skillFixture();
  await itemFixture({ content: choiceItemContent(question), skillId, stage: "youngTeens" });

  await changeSharedLibrary((db) =>
    db
      .insert(tables.curriculumItemSkills)
      .values({ itemId, linkedBy: "test", share: 1, skillId })
      .returning(),
  );
}

/** A curriculum of its own with three items in grade 6 math, and a plan for the first, with something to write. */
export async function writeItems({
  isWriting = false,
  question,
}: {
  isWriting?: boolean;
  /** What the bank asks about the first. */
  question?: string;
} = {}) {
  const curriculum = randomUUID();
  const codes = ["one", "two", "three"].map((name) => `${curriculum}.${name}`);

  await loadTestCurriculum({
    curriculum,
    isWriting,
    items: codes.map((code) => ({ code, id: code })),
  });

  const rows = await changeSharedLibrary((db) =>
    db.query.curriculumItems.findMany({
      columns: { id: true },
      orderBy: { position: "asc" },
      where: { framework: { publisherId: curriculum } },
    }),
  );

  const [first = "", second = "", third = ""] = rows.map(({ id }) => id);

  if (isWriting) {
    await writeTask(first);
  }

  if (question) {
    await writeQuestion({ itemId: first, question });
  }

  return { curriculum, first, planId: await writePlan({ itemId: first }), second, third };
}
