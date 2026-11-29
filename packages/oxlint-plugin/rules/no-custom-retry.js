import { defineRule } from "@oxlint/plugins";

const RETRY_PACKAGES = new Set(["async-retry", "p-retry"]);

function keyName(node) {
  if (node.type === "Identifier") {
    return node.name;
  }

  return node.type === "Literal" ? node.value : null;
}

export default defineRule({
  createOnce(context) {
    return {
      AssignmentExpression(node) {
        if (
          node.left.type === "MemberExpression" &&
          !node.left.computed &&
          keyName(node.left.property) === "maxRetries"
        ) {
          context.report({ messageId: "retry", node: node.left });
        }
      },

      ImportDeclaration(node) {
        if (RETRY_PACKAGES.has(node.source.value)) {
          context.report({ messageId: "retry", node });
        }
      },

      NewExpression(node) {
        if (node.callee.type === "Identifier" && node.callee.name === "RetryableError") {
          context.report({ messageId: "retry", node });
        }
      },

      Property(node) {
        if (!node.computed && keyName(node.key) === "maxRetries") {
          context.report({ messageId: "retry", node: node.key });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "Retries come from the workflow step and the AI SDK, not our own policy.",
    },
    messages: {
      retry:
        "Let it throw: a Workflow step retries a thrown error 3 times, and an AI call gets the AI SDK's retries and the Gateway's fallback models. A different policy needs a concrete failure those defaults miss; then disable this line with that failure as the reason (packages/core/AGENTS.md#retries).",
    },
    schema: [],
    type: "problem",
  },
});
