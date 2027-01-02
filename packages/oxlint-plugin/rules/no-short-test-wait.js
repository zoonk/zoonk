import { defineRule } from "@oxlint/plugins";

const WAITS = new Set(["waitFor", "waitUntil"]);

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        const { callee } = node;

        if (
          node.arguments.length === 1 &&
          callee.type === "MemberExpression" &&
          callee.object.name === "vi" &&
          WAITS.has(callee.property.name)
        ) {
          context.report({ messageId: "short", node });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "A test that waits for the database or a workflow outlasts a loaded machine.",
    },
    messages: {
      short:
        "Wait with `await expect.poll(() => value).toBe(…)`: it uses the limit the suite's Vitest config sets, while vi.waitFor and vi.waitUntil give up after 1 s, which a loaded machine can spend before a step starts.",
    },
    schema: [],
    type: "problem",
  },
});
