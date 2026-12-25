import { defineRule } from "@oxlint/plugins";

/**
 * `orderBy: { name: "asc", id: "asc" }` sorts by its keys' order, which `sort-keys` rewrites. The staff
 * API's own `orderBy: { direction, field }` isn't one.
 */
export default defineRule({
  createOnce(context) {
    return {
      Property(node) {
        if (
          !node.computed &&
          node.key.name === "orderBy" &&
          node.value.type === "ObjectExpression" &&
          node.value.properties.length > 1 &&
          !node.value.properties.some((property) => property.key?.name === "direction")
        ) {
          context.report({ messageId: "list", node: node.value });
        }
      },
    };
  },
  meta: {
    docs: { description: "A sort by several columns is a list, so nothing reorders it." },
    messages: {
      list: "Write a sort by several columns as a list: orderBy: (row) => [asc(row.name), asc(row.id)]. An object sorts by the order of its keys, which the key-sorting fix changes silently. Only a sort by a related table's column keeps the object, with this rule and sort-keys turned off for it.",
    },
    schema: [],
    type: "problem",
  },
});
