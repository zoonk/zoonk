import { defineRule } from "@oxlint/plugins";
import { classSource, elementName } from "../utils/jsx.js";

const BAR = new Set(["BottomBarActions", "TaskActions"]);
const BUTTON = /(?:Button|Link)$/u;
/** `buttonVariants(…)` with no other variant is the filled look, which only the main action wears. */
const FILLED = /buttonVariants\((?![^)]*variant:)/u;

function isInBar(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === "JSXElement" && BAR.has(elementName(parent.openingElement))) {
      return true;
    }
  }

  return false;
}

/** An icon button is square, which the bar can't tell from its words. */
function hasTextSize(opening) {
  const value = opening.attributes.find(
    (attr) => attr.type === "JSXAttribute" && attr.name.name === "size",
  )?.value;

  return value?.type === "Literal" && !String(value.value).startsWith("icon");
}

export default defineRule({
  createOnce(context) {
    return {
      JSXOpeningElement(node) {
        const name = elementName(node);

        if (!BUTTON.test(name) || !isInBar(node.parent)) {
          return;
        }

        const classes = classSource(context, node);

        if (FILLED.test(classes)) {
          context.report({ messageId: "main", node });
          return;
        }

        if (hasTextSize(node) || /buttonVariants\([^)]*size:/u.test(classes)) {
          context.report({ messageId: "size", node });
        }
      },
    };
  },

  meta: {
    docs: { description: "The bottom bar decides how big its buttons are." },
    messages: {
      main: "A bar's main action is `EnterButton` or `EnterLink` (`@zoonk/learn/_components/enter-button`): it has the width, the ⏎ hint and the key.",
      size: "Pass no size in a bottom bar: `BottomBarActions` gives each button its height, its label's size and its sides.",
    },
    schema: [],
    type: "problem",
  },
});
