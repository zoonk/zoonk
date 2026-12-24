import { defineRule } from "@oxlint/plugins";
import { chainedCalls, isWrite, queriedModel } from "./_query-chain.js";

const VISIBILITY = new Set(["openVisibleMistakeWhere", "visibleMistakeWhere"]);
const RELATION_FILTERS = new Set(["every", "none", "some"]);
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

/** `fields.mistakes.some(...)` on a plain list is not a query: a query's row comes from its filter. */
function isRowOfAFilter(name, node) {
  let scope = node.parent;

  while (scope) {
    if (
      /Function/u.test(scope.type) &&
      scope.params.some((param) => param.type === "Identifier" && param.name === name)
    ) {
      return scope.parent?.type !== "Property";
    }

    scope = scope.parent;
  }

  return false;
}

function isMistakeRelationFilter({ callee }) {
  return (
    callee.type === "MemberExpression" &&
    RELATION_FILTERS.has(callee.property.name) &&
    callee.object.type === "MemberExpression" &&
    callee.object.property.name === "mistakes" &&
    callee.object.object.type === "Identifier" &&
    isRowOfAFilter(callee.object.object.name, callee)
  );
}

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        if (
          isMistakeRelationFilter(node) &&
          !node.arguments.some((argument) => mentionsVisibility(argument))
        ) {
          context.report({ messageId: "hidden", node: node.callee });
        }
      },

      MemberExpression(node) {
        if (queriedModel(node) !== "Mistake") {
          return;
        }

        const calls = chainedCalls(node);

        const isVisible = calls.some(
          ({ args, name }) => name === "where" && args.some((filter) => mentionsVisibility(filter)),
        );

        if (!isVisible && !isWrite(calls)) {
          context.report({ messageId: "hidden", node });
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
        "Give this read `.where(visibleMistakeWhere)` (or openVisibleMistakeWhere): a mock's misses stay out of every list, count and AI context until it finishes, since an unfinished mock's questions go back to the pool. Raw SQL isn't checked, so it adds the same condition by hand. A read that must see every row, such as a content repair, disables this line and says why.",
    },
    schema: [],
    type: "problem",
  },
});
