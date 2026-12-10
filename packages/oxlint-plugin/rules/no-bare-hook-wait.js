import { defineRule } from "@oxlint/plugins";

function isCreateHookCall(node) {
  return (
    node?.type === "CallExpression" &&
    node.callee.type === "Identifier" &&
    node.callee.name === "createHook"
  );
}

export default defineRule({
  createOnce(context) {
    let hooks;

    function reportHookWait(node) {
      if (node?.type === "Identifier" && hooks.has(node.name)) {
        context.report({ messageId: "bare", node });
      }
    }

    return {
      AwaitExpression(node) {
        reportHookWait(node.argument);
      },

      before() {
        hooks = new Set();
      },

      ForOfStatement(node) {
        if (node.await) {
          reportHookWait(node.right);
        }
      },

      VariableDeclarator(node) {
        if (node.id.type === "Identifier" && isCreateHookCall(node.init)) {
          hooks.add(node.id.name);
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
