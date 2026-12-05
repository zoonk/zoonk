import { defineRule } from "@oxlint/plugins";
import { countChildren, elementName } from "../utils/jsx.js";

const MAX_READOUTS = 3;

function named(...names) {
  return (child) => names.includes(elementName(child.openingElement));
}

function isShownOnCondition(child) {
  return child.type === "JSXExpressionContainer" && child.expression.type === "LogicalExpression";
}

/**
 * How many of a screen's pieces can show at once. Pieces behind `&&` are one state each (a wait,
 * a failure, a cap), so they count as one together.
 */
function countShown(children, count) {
  const always = children.filter((child) => !isShownOnCondition(child));
  const onCondition = children.filter((child) => isShownOnCondition(child));

  return (
    countChildren(always, count) +
    Math.max(0, ...onCondition.map((child) => countChildren([child], count)))
  );
}

function check(context, node, children) {
  if (countShown(children, named("StageObject")) > 1) {
    context.report({ data: { piece: "object" }, messageId: "one", node });
  }

  if (countShown(children, named("StageTitle")) > 1) {
    context.report({ data: { piece: "title" }, messageId: "one", node });
  }

  if (countShown(children, named("StageLabel", "StageReadouts")) > 1) {
    context.report({ messageId: "line", node });
  }
}

export default defineRule({
  createOnce(context) {
    return {
      JSXElement(node) {
        check(context, node.openingElement, node.children);

        if (
          elementName(node.openingElement) === "StageReadouts" &&
          countChildren(node.children, () => true) > MAX_READOUTS
        ) {
          context.report({ messageId: "readouts", node: node.openingElement });
        }
      },
      JSXFragment(node) {
        check(context, node.openingFragment, node.children);
      },
    };
  },

  meta: {
    docs: { description: "A story screen has one object, one title and one line or row under it." },
    messages: {
      line: "A story screen has one line under its title: a `StageLabel` or one `StageReadouts` row, never both. What doesn't fit is another screen of the story, or it leaves.",
      one: "A story screen has one {{piece}}. A second thing the task earned is the story's next screen (a beat core sends), not a second {{piece}} here.",
      readouts:
        "A story screen's row holds three readouts at most. Keep the three a learner would miss; the rest belong to the page the story came from.",
    },
    schema: [],
    type: "problem",
  },
});
