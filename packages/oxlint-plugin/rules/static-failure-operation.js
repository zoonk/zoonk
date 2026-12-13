import { defineRule } from "@oxlint/plugins";

function isStringLiteral(node) {
  return node?.type === "Literal" && typeof node.value === "string";
}

function isBuiltText(node) {
  return (
    node?.type === "TemplateLiteral" || (node?.type === "BinaryExpression" && node.operator === "+")
  );
}

function findKey(options) {
  if (options?.type !== "ObjectExpression") {
    return null;
  }

  return (
    options.properties.find(
      (property) =>
        property.type === "Property" &&
        !property.computed &&
        property.key.type === "Identifier" &&
        property.key.name === "key",
    ) ?? null
  );
}

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        if (node.callee.type !== "Identifier" || node.callee.name !== "reportFailure") {
          return;
        }

        const [operation, options] = node.arguments;

        if (!isStringLiteral(operation)) {
          context.report({ messageId: "operation", node: operation ?? node });
        }

        const key = findKey(options);

        if (key && isBuiltText(key.value)) {
          context.report({ messageId: "key", node: key.value });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "A failure report's operation is fixed text, so it names one Sentry issue.",
    },
    messages: {
      key: "Pass a bounded name as `key` (an action, route or workflow), never text built from values: each distinct key opens its own Sentry issue, and built text can carry a learner's words. Values to read in the logs go in `details`.",
      operation:
        "reportFailure's operation must be a string literal: it is the Sentry issue's title and grouping, so values in it would split one failure into many issues and could carry a learner's words. Put the bounded name in `key` and other values in `details`.",
    },
    schema: [],
    type: "problem",
  },
});
