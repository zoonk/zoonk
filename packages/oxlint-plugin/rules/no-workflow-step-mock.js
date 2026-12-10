import { defineRule } from "@oxlint/plugins";

const STEP_MODULE = /^(?:\.{1,2}\/|@\/workflows\/)(?:(?:.*\/)?steps\/|.*-steps?(?:\.[cm]?ts)?$)/u;

function mockedModule(target) {
  return target?.type === "ImportExpression" ? target.source.value : target?.value;
}

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        const { callee } = node;

        if (callee.type !== "MemberExpression" || callee.object.name !== "vi") {
          return;
        }

        const method = callee.property.name;

        if (!["mock", "doMock", "spyOn"].includes(method)) {
          return;
        }

        const target = node.arguments[0];

        const source =
          method === "spyOn"
            ? context.sourceCode.ast.body.find(
                (statement) =>
                  statement.type === "ImportDeclaration" &&
                  statement.specifiers.some(
                    (specifier) =>
                      specifier.type === "ImportNamespaceSpecifier" &&
                      specifier.local.name === target?.name,
                  ),
              )?.source.value
            : mockedModule(target);

        if (
          typeof source === "string" &&
          !source.includes("/packages/") &&
          STEP_MODULE.test(source)
        ) {
          context.report({ messageId: "mock", node });
        }
      },
    };
  },
  meta: {
    messages: {
      mock: "Run real workflow steps and fake the external dependency, or explain why this failure or execution count requires observing the step.",
    },
    schema: [],
    type: "problem",
  },
});
