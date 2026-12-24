import { randomUUID } from "node:crypto";
import { type SchoolClass } from "@zoonk/ai/tasks/schools/school-class-schema";
import { type TeachingPlan } from "../../library/official-units/school-unit-contract";
import { changeSharedLibrary } from "../access/shared-library";
import { loadCurriculum } from "../curricula/load-curriculum";
import { type PlanContent } from "../library/plan-content";
import { addPlanVersion } from "../library/store-unit";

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
    groups: "Pairs",
    prepare: null,
    question: "What matches?",
    safety: null,
    steps: ["Fold the strip.", "Compare."],
    title: "Fold and compare",
    trouble: "The strip tears.",
  },
  ahead: "Try eighths.",
  behind: "Fold the first one for them.",
  bring: ["26 paper strips", "Chalk"],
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

/** A curriculum of its own with three items in grade 6 math, and a plan for the first. */
export async function writeItems() {
  const curriculum = randomUUID();
  const codes = ["one", "two", "three"].map((name) => `${curriculum}.${name}`);

  await loadCurriculum({
    framework: {
      credit: null,
      id: curriculum,
      language: "en",
      license: null,
      name: "Test curriculum",
      place: null,
      publisher: curriculum,
      source: null,
      textUse: "show",
      validFrom: null,
      validTo: null,
      version: "1",
    },
    items: codes.map((code, order) => ({
      code,
      grades: ["6"],
      id: code,
      kind: "standard",
      order,
      otherCodes: [],
      parent: null,
      replacedBy: null,
      shortTitle: `Item ${order + 1}`,
      subjects: ["math"],
      teachable: true,
      text: `What item ${order + 1} asks`,
    })),
  });

  const rows = await changeSharedLibrary((db) =>
    db.curriculumItem.findMany({
      orderBy: { position: "asc" },
      select: { id: true },
      where: { framework: { publisherId: curriculum } },
    }),
  );

  const [first = "", second = "", third = ""] = rows.map(({ id }) => id);

  return { curriculum, first, planId: await writePlan({ itemId: first }), second, third };
}
