import { defineRule } from "@oxlint/plugins";
import { elementName } from "../utils/jsx.js";

const BUDDY_BUTTON = /^(?:TutorAskButton|AskTutor|AskTutorEntry|MainAskTutor|AskBuddy)$/u;

const PASSES_THROUGH = new Set([
  "ConditionalExpression",
  "JSXExpressionContainer",
  "JSXFragment",
  "LogicalExpression",
]);

function isRow(opening) {
  return opening.attributes.some(
    (attribute) => attribute.type === "JSXAttribute" && attribute.name.name === "appearance",
  );
}

export default defineRule({
  createOnce(context) {
    return {
      JSXElement(node) {
        const opening = node.openingElement;

        if (
          !BUDDY_BUTTON.test(elementName(opening)) ||
          isRow(opening) ||
          /\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(context.filename)
        ) {
          return;
        }

        let { parent } = node;

        while (parent && PASSES_THROUGH.has(parent.type)) {
          ({ parent } = parent);
        }

        if (parent?.type === "JSXElement") {
          context.report({ messageId: "ask", node: opening });
        }
      },
    };
  },

  meta: {
    docs: { description: "A bar seats the buddy's button itself, from its `ask` prop." },
    messages: {
      ask: "Pass the buddy's button as the bar's `ask` (`BottomBarActions`, `QuestionActions`, `TaskActions`, `Steps`): the bar seats it last, after the main action, on every screen. A screen never places it.",
    },
    schema: [],
    type: "problem",
  },
});
