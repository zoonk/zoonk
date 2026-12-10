import { defineRule } from "@oxlint/plugins";

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        const { callee } = node;

        if (
          callee.type !== "MemberExpression" ||
          callee.object.name !== "vi" ||
          !["mock", "doMock"].includes(callee.property.name)
        ) {
          return;
        }

        const target = node.arguments[0];
        const source = target?.type === "ImportExpression" ? target.source.value : target?.value;

        if (
          typeof source === "string" &&
          /^(?:@zoonk\/core(?:\/|$)|(?:\.\.\/)+packages\/core\/)/u.test(source)
        ) {
          context.report({ messageId: "mock", node });
        }
      },
    };
  },
  meta: {
    messages: {
      mock: "Test the route through real HTTP and authenticated fixtures, or explain a refusal or failure the real capability cannot safely produce.",
    },
    schema: [],
    type: "problem",
  },
});
