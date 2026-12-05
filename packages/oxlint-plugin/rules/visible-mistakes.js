import { defineRule } from "@oxlint/plugins";

const READS = new Set([
  "aggregate",
  "count",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "findUnique",
  "findUniqueOrThrow",
  "groupBy",
]);

const VISIBILITY = new Set(["openVisibleMistakeWhere", "visibleMistakeWhere"]);
const SKIPPED_KEYS = new Set(["loc", "parent", "range"]);

function mentionsVisibility(node) {
  if (!node || typeof node !== "object") {
    return false;
  }

  if (node.type === "Identifier" && VISIBILITY.has(node.name)) {
    return true;
  }

  return Object.entries(node).some(
    ([key, value]) =>
      !SKIPPED_KEYS.has(key) &&
      (Array.isArray(value)
        ? value.some((child) => mentionsVisibility(child))
        : mentionsVisibility(value)),
  );
}

function isMistakeRead(callee) {
  return (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    READS.has(callee.property.name) &&
    callee.object.type === "MemberExpression" &&
    !callee.object.computed &&
    callee.object.property.name === "mistake"
  );
}

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        if (isMistakeRead(node.callee) && !node.arguments.some((arg) => mentionsVisibility(arg))) {
          context.report({ messageId: "hidden", node: node.callee });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "Every read of a learner's mistakes leaves out an unfinished mock's misses.",
    },
    messages: {
      hidden:
        "Put visibleMistakeWhere (or openVisibleMistakeWhere) in this read's where: a mock's misses stay out of every list, count and AI context until it finishes, since an unfinished mock's questions go back to the pool. A read that must see every row, such as a content repair, disables this line and says why.",
    },
    schema: [],
    type: "problem",
  },
});
