import { defineRule } from "@oxlint/plugins";

function isCreateHookCall(node) {
  return (
    node?.type === "CallExpression" &&
    node.callee.type === "Identifier" &&
    node.callee.name === "createHook"
  );
}

function findDefinition({ node, sourceCode }) {
  for (let scope = sourceCode.getScope(node); scope; scope = scope.upper) {
    const definition = scope.set.get(node.name)?.defs[0];

    if (definition) {
      return definition;
    }
  }

  return null;
}

/** `createHook(...)` itself, or a name its own scope binds to one. */
function isHook({ node, sourceCode }) {
  if (isCreateHookCall(node)) {
    return true;
  }

  if (node?.type !== "Identifier") {
    return false;
  }

  const definition = findDefinition({ node, sourceCode });
  return definition?.type === "Variable" && isCreateHookCall(definition.node.init);
}

export default defineRule({
  createOnce(context) {
    function reportHookWait(node) {
      if (isHook({ node, sourceCode: context.sourceCode })) {
        context.report({ messageId: "bare", node });
      }
    }

    return {
      AwaitExpression(node) {
        reportHookWait(node.argument);
      },

      ForOfStatement(node) {
        if (node.await) {
          reportHookWait(node.right);
        }
      },
    };
  },
  meta: {
    docs: {
      description: "A run waiting on a hook says until when, so the stall check sees it waiting.",
    },
    messages: {
      bare: "Wait through waitForAnswer (apps/api/src/workflows/_shared/wait-for-answer.ts): a hook writes no event while it waits, so after 30 minutes the stall check reads the run as dead, reports it failed and cancels it.",
    },
    schema: [],
    type: "problem",
  },
});
