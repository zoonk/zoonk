import { defineRule } from "@oxlint/plugins";

const FIRST = { deleteFirst: "deleteAll", updateFirst: "updateAll" };
const COMPARISONS = new Set(["eq", "gt", "gte", "in", "lt", "lte", "neq", "notIn"]);

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        const { arguments: given, callee } = node;

        if (callee.type !== "MemberExpression" || callee.property.type !== "Identifier") {
          return;
        }

        const { name } = callee.property;

        if (Object.hasOwn(FIRST, name)) {
          context.report({
            data: { name, safe: FIRST[name] },
            messageId: "first",
            node: callee.property,
          });
        }

        if (
          COMPARISONS.has(name) &&
          callee.object.type === "MemberExpression" &&
          given[0]?.type === "MemberExpression" &&
          context.sourceCode.getText(callee.object) === context.sourceCode.getText(given[0])
        ) {
          context.report({ messageId: "itself", node });
        }
      },
    };
  },
  meta: {
    docs: { description: "A write that names one row checks its whole filter as it writes." },
    messages: {
      first:
        "`{{name}}` finds the row, then writes by its key without the rest of your filter, so of two requests claiming one row, both can win. Write `found(query.{{safe}}(...))`, or `foundOrNull(...)` when no row may match, from @zoonk/db.",
      itself:
        "This compares a column with itself, so it matches every row that has one. The callback's parameter probably hides a variable of the same name: name it after its model.",
    },
    schema: [],
    type: "problem",
  },
});
