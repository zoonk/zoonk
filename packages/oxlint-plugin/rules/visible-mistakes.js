import { defineRule } from "@oxlint/plugins";

const READS = new Set(["findFirst", "findMany"]);
const VISIBILITY = new Set(["openVisibleMistakeWhere", "visibleMistakeWhere"]);
const NESTED_QUERY_KEYS = new Set(["AND", "NOT", "OR", "where", "with"]);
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

/** `mistakes: { … }` or `mistakes: true` inside a query's `where` or `with`, or a `matching` filter. */
function isMistakeRelation(property) {
  if (keyName(property) !== "mistakes") {
    return false;
  }

  const { type, value } = property.value;

  if (type !== "ObjectExpression" && !(type === "Literal" && value === true)) {
    return false;
  }

  for (let node = property.parent; node; node = node.parent) {
    if (NESTED_QUERY_KEYS.has(keyName(node)) || isFilterCall(node)) {
      return true;
    }
  }

  return false;
}

/** `matching.goals({ … })`: a filter outside `db.query`. */
function isFilterCall(node) {
  return (
    node.type === "CallExpression" &&
    node.callee.type === "MemberExpression" &&
    node.callee.object.name === "matching"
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
    callee.object.property.name === "mistakes"
  );
}

function isMistakeTable(node) {
  return (
    node?.type === "MemberExpression" &&
    node.object.name === "tables" &&
    node.property.name === "mistakes"
  );
}

/** `.from(tables.mistakes)` or a join, whose condition sits anywhere in the same statement, and `$count`. */
function isMistakeSelect({ arguments: args, callee }) {
  return (
    callee.type === "MemberExpression" &&
    /^(?:\$count|from|(?:full|inner|left|right)Join)$/u.test(callee.property.name) &&
    isMistakeTable(args[0])
  );
}

function getWholeChain(node) {
  let chain = node;

  while (chain.parent?.type === "MemberExpression" || chain.parent?.type === "CallExpression") {
    if (chain.parent.type === "CallExpression" && chain.parent.callee !== chain) {
      break;
    }

    chain = chain.parent;
  }

  return chain;
}

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        if (isMistakeRead(node.callee) && !readsVisibleRows(node.arguments)) {
          context.report({ messageId: "hidden", node: node.callee });
        }

        if (isMistakeSelect(node) && !mentionsVisibility(getWholeChain(node))) {
          context.report({ messageId: "hidden", node: node.arguments[0] });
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
        if (isMistakeRelation(node) && !mentionsVisibility(node.value)) {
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
      hidden:
        "Put visibleMistakeWhere (or openVisibleMistakeWhere) in this read's own where object: a mock's misses stay out of every list, count and AI context until it finishes, since an unfinished mock's questions go back to the pool. Raw SQL isn't checked, so it adds the same condition by hand. A read that must see every row, such as a content repair, disables this line and says why.",
      overwritten:
        "This OR and the visibility rule's own OR replace each other, whichever comes last. Put both in an AND: { AND: [visibleMistakeWhere, { OR: [...] }] }.",
    },
    schema: [],
    type: "problem",
  },
});
