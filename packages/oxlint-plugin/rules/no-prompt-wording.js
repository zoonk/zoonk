import { defineRule } from "@oxlint/plugins";

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        const { callee } = node;

        if (
          callee.type !== "MemberExpression" ||
          !["toBe", "toContain", "toEqual", "toMatch", "toStrictEqual"].includes(
            callee.property.name,
          )
        ) {
          return;
        }

        const expectCall =
          callee.object.property?.name === "not" ? callee.object.object : callee.object;

        const actual = expectCall.arguments?.[0];
        const received = actual?.type === "ChainExpression" ? actual.expression : actual;
        const name = received?.property?.name ?? received?.name;
        const expected = node.arguments[0];

        if (
          expectCall.callee?.name === "expect" &&
          /^(?:systemPrompt|instructions|prompt)$/u.test(name) &&
          expected?.type === "Literal" &&
          typeof expected.value === "string" &&
          /\p{L}+\s+\p{L}+/u.test(expected.value)
        ) {
          context.report({ messageId: "wording", node });
        }
      },
    };
  },
  meta: {
    messages: {
      wording:
        "Check prompt inputs, variant selection or language as data, and evaluate instruction wording against model outputs.",
    },
    schema: [],
    type: "problem",
  },
});
