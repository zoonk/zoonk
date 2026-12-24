import { defineRule } from "@oxlint/plugins";
import { chainedCalls, isWrite, queriedModel } from "./_query-chain.js";

const RAW_READERS = new Set([
  "examEditionSchema",
  "examStructureSchema",
  "getCachedBlueprintRow",
  "readBlueprintContent",
  "readExamBlueprint",
  "readOfficialExamStructure",
  "toExamText",
]);

/** The columns that hold the documents' own words; the learner reader translates them. */
const TEXT_COLUMNS = new Set(["edition", "name", "role", "structure", "topicFrequency"]);

/** Work on the exam as written: research, freshness, staff, tools, seeds and tests. */
const OFFICIAL_WORK =
  /(?:^|\/)(?:staff\/|workflows\/(?:research|freshness)\/|apps\/(?:admin|cli)\/|packages\/db\/.*\/seed\/|_test-utils\/|.*\.test\.[cm]?[jt]sx?$)/u;

/**
 * The core files allowed to read the exam as written, each reviewed, so a new raw read anywhere else
 * fails. A file joins only for one of these reasons.
 */
const OFFICIAL_FILES = [
  // Staff's fixes to the exam as written.
  "content-fixes/handlers/exam-facts.ts",
  "content-fixes/handlers/exam-words.ts",
  "content-fixes/handlers/item-set.ts",
  "content-fixes/handlers/structure-graphs.ts",
  // Official work: research, identity, freshness, saving, and the reader and its words.
  "exams/cutoffs/target-cutoff-research.ts",
  "goals/course-weights-research.ts",
  "language/exam-speaking/_utils/exam-speaking-setup.ts",
  "library/curriculum/exam-graph-repair.ts",
  "library/exams/check-freshness.ts",
  "library/exams/exam-identity.ts",
  "library/exams/exam-learners.ts",
  "library/exams/find-same-exam.ts",
  "library/exams/notice-formats.ts",
  "library/exams/notice-reading.ts",
  "library/exams/official-exam-structure.ts",
  "library/exams/record-choice-options.ts",
  "library/exams/record-exam-days.ts",
  "library/exams/record-subject-questions.ts",
  "library/exams/record-topic-frequency.ts",
  "library/exams/save-exam-blueprint.ts",
  "library/exams/words/exam-wording-input.ts",
  "library/exams/words/exam-publication.ts",
  "library/exams/words/learner-exam.ts",
  // Facts with no words in them: dates, a scale, the tested language, the exam's identity.
  "exams/_utils/exam-calendar.ts",
  "exams/_utils/notice-day.ts",
  "exams/_utils/plan-exam-days.ts",
  "exams/estimates/load-goal-estimate.ts",
  "goals/_utils/course-exam.ts",
  "goals/create-goals.ts",
  "library/exams/exam-days-lookup-view.ts",
  "plans/_utils/plan-exam-target.ts",
  // Rows handed to the learner reader (toLearnerBlueprint, toLearnerExamGoal) in the same function.
  "checkpoints/_utils/owned-challenge.ts",
  "exams/essays/start-writing.ts",
  "exams/essays/writing-supply.ts",
  "exams/listening/listening-exam.ts",
  "exams/listening/listening-skills.ts",
  "exams/mocks/_utils/owned-mock.ts",
  "exams/mocks/mock-writing-skills.ts",
  "exams/statutes/statute-drill-targets.ts",
  "learner/facts/other-exam-goals.ts",
  "learner/placement/_utils/placement-goal-exam.ts",
  "learner/placement/_utils/placement-plan-build.ts",
  "learner/summary/_utils/summary-goals.ts",
  "learner/writing-skills.ts",
  "library/curriculum/curriculum-goal.ts",
  "library/curriculum/reusable-curriculum.ts",
  "library/curriculum/skill-extensions.ts",
  "library/items/past-questions.ts",
  "library/items/writing-prompt-pool.ts",
  "library/lessons/_utils/lesson-exams.ts",
  "lookahead/item-exam.ts",
  "lookahead/placement-item-skills.ts",
  "lookahead/plan-outline-needs.ts",
  "lookahead/short-plan-practice.ts",
  "lookahead/writing-preparation.ts",
  "plans/_utils/linked-plan.ts",
  "plans/_utils/planner-exam-facts.ts",
  "view-models/onboarding/_utils/exam-facts.ts",
  "view-models/onboarding/_utils/worded-exam.ts",
];

const COUNTS = new Set(["aggregate", "count"]);

/** Rows read whole, or a `select` that names a text column. */
function readsText(calls) {
  if (isWrite(calls) || calls.some(({ name }) => COUNTS.has(name))) {
    return false;
  }

  const selects = calls.filter(({ name }) => name === "select");

  return (
    selects.length === 0 ||
    selects.some(({ args }) => args.some((column) => TEXT_COLUMNS.has(column.value)))
  );
}

/** `countRows(query)` reads a number. */
function isCounted(calls, node) {
  const { parent } = calls.at(-1)?.node ?? node;
  return parent?.type === "CallExpression" && parent.callee.name === "countRows";
}

/** `include("examBlueprint")` reads the whole row, and `include("examBlueprint", (exam) => ...)` what its callback picks. */
function includesText({ arguments: [relation, shape], callee }) {
  if (
    callee.type !== "MemberExpression" ||
    callee.property.name !== "include" ||
    relation?.value !== "examBlueprint"
  ) {
    return false;
  }

  if (!shape) {
    return true;
  }

  const calls = [];
  let link = shape.type === "ArrowFunctionExpression" ? shape.body : null;

  while (link?.type === "CallExpression" && link.callee.type === "MemberExpression") {
    calls.push({ args: link.arguments, name: link.callee.property.name });
    link = link.callee.object;
  }

  return link?.type === "Identifier" && link.name === shape.params[0]?.name && readsText(calls);
}

export default defineRule({
  createOnce(context) {
    let official = false;

    return {
      before() {
        const path = context.filename.replaceAll("\\", "/");

        official =
          OFFICIAL_WORK.test(path) ||
          OFFICIAL_FILES.some((file) => path.endsWith(`/packages/core/src/${file}`));
      },

      CallExpression(node) {
        if (!official && includesText(node)) {
          context.report({ messageId: "learner", node: node.callee.property });
        }
      },

      ImportDeclaration(node) {
        if (official || node.importKind === "type") {
          return;
        }

        for (const specifier of node.specifiers) {
          if (specifier.importKind !== "type" && RAW_READERS.has(specifier.imported?.name)) {
            context.report({ messageId: "learner", node: specifier });
          }
        }
      },

      MemberExpression(node) {
        if (official || queriedModel(node) !== "ExamBlueprint") {
          return;
        }

        const calls = chainedCalls(node);

        if (readsText(calls) && !isCounted(calls, node)) {
          context.report({ messageId: "learner", node });
        }
      },
    };
  },
  meta: {
    docs: { description: "Learner-facing exam text comes through the learner exam reader." },
    messages: {
      learner:
        'Read the exam in goal.language with readLearnerExamBlueprint, loadLearnerBlueprint, or toLearnerBlueprint. Use wording: "store" when saving exam text or names.',
    },
    schema: [],
    type: "problem",
  },
});
