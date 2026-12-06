import { defineRule } from "@oxlint/plugins";

const RAW_READERS = new Set([
  "examStructureSchema",
  "getCachedBlueprintRow",
  "readBlueprintContent",
  "readExamBlueprint",
  "readOfficialExamStructure",
  "toExamText",
]);

const OFFICIAL_WORK =
  /(?:^|\/)(?:library\/exams\/|staff\/|workflows\/(?:research|freshness)\/|apps\/(?:admin|cli)\/|packages\/db\/.*\/seed\/|_test-utils\/|.*\.test\.[cm]?[jt]sx?$)/u;

const LOCALIZES_LOADED_ROWS = new Set(["toLearnerBlueprint", "toLearnerExamGoal"]);

function readsFullBlueprint(node) {
  const { callee } = node;
  const [query] = node.arguments;

  return (
    callee.type === "MemberExpression" &&
    callee.property.name?.startsWith("find") &&
    callee.object.type === "MemberExpression" &&
    callee.object.property.name === "examBlueprint" &&
    query?.type === "ObjectExpression" &&
    !query.properties.some((property) => property.key?.name === "select")
  );
}

export default defineRule({
  createOnce(context) {
    let official = false;
    let localizesRows = false;

    return {
      before() {
        const path = context.filename.replaceAll("\\", "/");
        official = OFFICIAL_WORK.test(path) || path.endsWith("/goals/course-weights-research.ts");
        localizesRows = false;
      },

      Program(node) {
        localizesRows = node.body.some(
          (entry) =>
            entry.type === "ImportDeclaration" &&
            entry.source.value.endsWith("/words/learner-exam") &&
            entry.specifiers.some((specifier) =>
              LOCALIZES_LOADED_ROWS.has(specifier.imported?.name),
            ),
        );
      },

      CallExpression(node) {
        if (!official && !localizesRows && readsFullBlueprint(node)) {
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
