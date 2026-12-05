import { defineRule } from "@oxlint/plugins";

const READS = new Set([
  "aggregate",
  "count",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "findUnique",
  "findUniqueOrThrow",
  "groupBy",
]);

const VISIBILITY = new Set(["openVisibleMistakeWhere", "visibleMistakeWhere"]);
const RELATION_FILTERS = new Set(["every", "none", "some"]);
const SKIPPED_KEYS = new Set(["loc", "parent", "range"]);

function keyName(property) {
  if (property.type !== "Property" || property.computed) {
    return null;
  }

  return property.key.type === "Identifier" ? property.key.name : property.key.value;
}

function mentionsVisibility(node) {
  if (!node || typeof node !== "object") {
    return false;
  }

  if (node.type === "Identifier" && VISIBILITY.has(node.name)) {
    return true;
  }

  return Object.entries(node).some(
    ([key, value]) =>
      !SKIPPED_KEYS.has(key) &&
      (Array.isArray(value)
        ? value.some((child) => mentionsVisibility(child))
        : mentionsVisibility(value)),
  );
}

function isVisibilitySpread(property) {
  return (
    property.type === "SpreadElement" &&
    property.argument.type === "Identifier" &&
    VISIBILITY.has(property.argument.name)
  );
}

function isMistakeRelationFilter(property) {
  return (
    keyName(property) === "mistakes" &&
    property.value.type === "ObjectExpression" &&
    property.value.properties.some((child) => RELATION_FILTERS.has(keyName(child)))
  );
}

function readsVisibleRows(args) {
  const [query] = args;

  const where =
    query?.type === "ObjectExpression"
      ? query.properties.find((property) => keyName(property) === "where")
      : null;

  return Boolean(where && mentionsVisibility(where.value));
}

function isMistakeRead(callee) {
  return (
    callee.type === "MemberExpression" &&
    !callee.computed &&
    READS.has(callee.property.name) &&
    callee.object.type === "MemberExpression" &&
    !callee.object.computed &&
    callee.object.property.name === "mistake"
  );
}

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        if (isMistakeRead(node.callee) && !readsVisibleRows(node.arguments)) {
          context.report({ messageId: "hidden", node: node.callee });
        }
      },

      ObjectExpression(node) {
        const hasSpread = node.properties.some((property) => isVisibilitySpread(property));
        const overwrite = node.properties.find((property) => keyName(property) === "OR");

        if (hasSpread && overwrite) {
          context.report({ messageId: "overwritten", node: overwrite });
        }
      },

      Property(node) {
        if (isMistakeRelationFilter(node) && !mentionsVisibility(node.value)) {
          context.report({ messageId: "hidden", node: node.key });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "Every read of a learner's mistakes leaves out an unfinished mock's misses.",
    },
    messages: {
      overwritten:
        "This OR and the visibility rule's own OR replace each other, whichever comes last. Put both in an AND: { AND: [visibleMistakeWhere, { OR: [...] }] }.",
      hidden:
        "Put visibleMistakeWhere (or openVisibleMistakeWhere) in this read's own where object: a mock's misses stay out of every list, count and AI context until it finishes, since an unfinished mock's questions go back to the pool. Raw SQL isn't checked, so it adds the same condition by hand. A read that must see every row, such as a content repair, disables this line and says why.",
    },
    schema: [],
    type: "problem",
  },
});
