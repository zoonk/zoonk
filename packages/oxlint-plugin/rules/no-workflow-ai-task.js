import { defineRule } from "@oxlint/plugins";

const TASKS = "@zoonk/ai/tasks/";

function isGenerationModule(source) {
  return (
    source.startsWith(TASKS) ||
    source.startsWith("@zoonk/ai/evaluate/") ||
    source === "@zoonk/ai/direct-providers" ||
    source === "@zoonk/ai/gateway" ||
    source.startsWith("@ai-sdk/") ||
    source === "ai"
  );
}

// These run in workflow code between steps. None calls a model.
const WORKFLOW_HELPERS = new Set([
  "audio/clip-voicing-plan:buildClipVoicingPlan",
  "audio/clip-voicing-plan:owesWordIpa",
  "audio/judge-clip:PRONUNCIATION_LISTENS",
  "audio/judge-clip:judgeClip",
  "audio/judge-clip:pickFallbackClip",
  "curriculum/_utils/bounded-path:buildsBoundedPath",
  "curriculum/_utils/skill-graph-sections:toSectionCalls",
  "items/item-schemas:groupDrawingRequests",
  "language/level-test-bank-parts:writeLevelTestBankParts",
  "language/level-test-levels:LEVEL_TEST_LEVELS",
]);

function isType(node) {
  return node.importKind === "type" || node.exportKind === "type";
}

function isAllowed(specifier, source) {
  if (isType(specifier)) {
    return true;
  }

  if (
    !source.startsWith(TASKS) ||
    (specifier.type !== "ImportSpecifier" && specifier.type !== "ExportSpecifier")
  ) {
    return false;
  }

  const name = specifier.imported ?? specifier.local;
  return WORKFLOW_HELPERS.has(`${source.slice(TASKS.length)}:${name?.name ?? name?.value}`);
}

export default defineRule({
  createOnce(context) {
    function check(node) {
      const sourceNode = node.type === "CallExpression" ? node.arguments[0] : node.source;

      const source =
        sourceNode?.type === "TemplateLiteral"
          ? sourceNode.quasis[0]?.value.cooked
          : sourceNode?.value;

      if (typeof source !== "string" || !isGenerationModule(source) || isType(node)) {
        return;
      }

      if (node.specifiers?.length && node.specifiers.every((item) => isAllowed(item, source))) {
        return;
      }

      context.report({ messageId: "task", node });
    }

    return {
      CallExpression(node) {
        if (node.callee.type === "Identifier" && node.callee.name === "require") {
          check(node);
        }
      },
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
      ImportDeclaration: check,
      ImportExpression: check,
    };
  },
  meta: {
    docs: { description: "Workflow steps run generation through Core." },
    messages: {
      task: "Move the task, its input and its result handling into a core capability and call it from a workflow step. Keep one model call per step. Import types with type.",
    },
    schema: [],
    type: "problem",
  },
});
