import { defineRule } from "@oxlint/plugins";

/** A company's own tables are read through the doors, which end every order themselves. */
const DOOR_TABLE = /^(?:teams[A-Z]\w*|practice(?:Lines|Runs))$/u;

/** No two rows have these alike, or no two of one parent: the database keeps a place, and one side of a pair, to one row. */
const UNIQUE = new Set([
  "chapterId",
  "day",
  "documentId",
  "groupId",
  "id",
  "lessonId",
  "personId",
  "position",
  "skillId",
  "sourceId",
]);

const SORTS = new Set(["asc", "desc"]);

function findTable(node) {
  for (let up = node.parent; up; up = up.parent) {
    const table = up.type === "CallExpression" && up.callee.object;

    if (table && table.type === "MemberExpression" && table.object.property?.name === "query") {
      return table.property.name;
    }
  }

  return null;
}

function findColumn(node) {
  if (node?.type === "CallExpression") {
    return SORTS.has(node.callee.name) ? findColumn(node.arguments[0]) : undefined;
  }

  return node?.type === "MemberExpression" ? node.property.name : null;
}

/** The last column of a sort. Undefined for one that's made somewhere else, where it's looked at itself. */
function findLast(order) {
  switch (order.type) {
    case "ObjectExpression": {
      const last = order.properties.at(-1);
      return last?.value?.type === "ObjectExpression" ? null : last?.key?.name;
    }

    case "ArrowFunctionExpression":
      return findLast(order.body);
    case "ArrayExpression":
      return order.elements.at(-1)?.type === "SpreadElement"
        ? undefined
        : findColumn(order.elements.at(-1));
    case "CallExpression":
    case "MemberExpression":
    case "TaggedTemplateExpression":
      return findColumn(order);
    default:
  }
}

/** Two rows alike in what a list is sorted by come in either order, another one each time it's read. */
export default defineRule({
  createOnce(context) {
    const check = (order, node) => {
      const last = findLast(order);

      if (last !== undefined && !UNIQUE.has(last)) {
        context.report({ messageId: "open", node });
      }
    };

    return {
      CallExpression(node) {
        if (node.callee.property?.name === "orderBy" && node.arguments.length > 0) {
          check(node.arguments.at(-1), node);
        }
      },

      Property(node) {
        if (
          !node.computed &&
          node.key.name === "orderBy" &&
          !DOOR_TABLE.test(findTable(node) ?? "")
        ) {
          check(node.value, node.value);
        }
      },
    };
  },
  meta: {
    docs: { description: "An order ends on something no two rows have alike." },
    messages: {
      open: "Rows alike in this come in another order each time, so a list swaps them, and a page of it can miss one or show it twice. End the sort on the table's id: orderBy: (row) => [desc(row.startsAt), desc(row.id)].",
    },
    schema: [],
    type: "problem",
  },
});
