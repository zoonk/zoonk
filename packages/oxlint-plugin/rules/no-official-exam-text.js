import { defineRule } from "@oxlint/plugins";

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

function propertyNamed(object, name) {
  return object?.type === "ObjectExpression"
    ? object.properties.find((property) => property.key?.name === name)?.value
    : undefined;
}

/** `columns` that name a text column, or a whole row (`true`, or no `columns`). */
function readsText(pick) {
  if (pick?.type === "Literal") {
    return pick.value === true;
  }

  if (pick?.type !== "ObjectExpression") {
    return false;
  }

  const columns = propertyNamed(pick, "columns");

  return (
    !columns ||
    (columns.type === "ObjectExpression" &&
      columns.properties.some(
        (property) =>
          TEXT_COLUMNS.has(property.key?.name) &&
          !(property.value?.type === "Literal" && property.value.value === false),
      ))
  );
}

/** Follows `with` through relations to the exam's own row. */
function readsBlueprintThrough(query) {
  const relations = propertyNamed(query, "with");

  return (
    relations?.type === "ObjectExpression" &&
    relations.properties.some((property) =>
      property.key?.name === "examBlueprint"
        ? readsText(property.value)
        : readsBlueprintThrough(property.value),
    )
  );
}

function readsOfficialText(node) {
  const { callee } = node;
  const [query] = node.arguments;

  if (callee.type !== "MemberExpression" || query?.type !== "ObjectExpression") {
    return false;
  }

  const onBlueprint =
    callee.object.type === "MemberExpression" &&
    callee.object.property.name === "examBlueprints" &&
    callee.property.name?.startsWith("find");

  return onBlueprint ? readsText(query) : readsBlueprintThrough(query);
}

/** `tables.examBlueprints.structure`, as `select` names a column. */
function namesTextColumn({ object, property }) {
  return (
    TEXT_COLUMNS.has(property.name) &&
    object.type === "MemberExpression" &&
    object.property.name === "examBlueprints" &&
    object.object.name === "tables"
  );
}

export default defineRule({
  createOnce(context) {
    let official = false;

    return {
      CallExpression(node) {
        if (!official && readsOfficialText(node)) {
          context.report({ messageId: "learner", node });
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
        if (!official && namesTextColumn(node)) {
          context.report({ messageId: "learner", node });
        }
      },
      before() {
        const path = context.filename.replaceAll("\\", "/");

        official =
          OFFICIAL_WORK.test(path) ||
          OFFICIAL_FILES.some((file) => path.endsWith(`/packages/core/src/${file}`));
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
