import { defineRule } from "@oxlint/plugins";

function keyAttribute(opening) {
  return opening.attributes.find(
    (attribute) => attribute.type === "JSXAttribute" && attribute.name.name === "key",
  );
}

/**
 * The keyed elements one child slot can render. A conditional renders one branch, so both
 * branches belong to the same slot. A nested fragment or array is a list of its own.
 */
function slotKeys(node) {
  switch (node?.type) {
    case "JSXElement": {
      const key = keyAttribute(node.openingElement);
      return key?.value ? [key] : [];
    }
    case "JSXExpressionContainer":
      return slotKeys(node.expression);
    case "ConditionalExpression":
      return [...slotKeys(node.consequent), ...slotKeys(node.alternate)];
    case "LogicalExpression":
      return slotKeys(node.right);
    default:
      return [];
  }
}

function checkChildren(context, children) {
  const seen = new Map();

  for (const child of children) {
    const own = new Set();

    for (const key of slotKeys(child)) {
      const text = context.sourceCode.getText(key.value);

      if (seen.has(text) && !own.has(text)) {
        context.report({ data: { key: text }, messageId: "duplicate", node: key });
      }

      own.add(text);
    }

    for (const text of own) {
      seen.set(text, true);
    }
  }
}

/**
 * React tells siblings apart by key. Two siblings with one key leave the second out of React's
 * bookkeeping, so its screen stays on the page after React thinks it's gone, under the next one.
 */
export default defineRule({
  createOnce(context) {
    return {
      JSXElement(node) {
        checkChildren(context, node.children);
      },
      JSXFragment(node) {
        checkChildren(context, node.children);
      },
    };
  },
  meta: {
    messages: {
      duplicate:
        "Another sibling already has key={{key}}. React keeps only one of them, so the other can stay on screen after it should be gone. Give each sibling its own key, or drop a key the sibling doesn't need.",
    },
    type: "problem",
  },
});
