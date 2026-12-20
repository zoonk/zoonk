import { defineRule } from "@oxlint/plugins";
import { classSource, elementName } from "../utils/jsx.js";

/** The pieces a screen's bottom bar is drawn with, and the props that pass one. */
const BAR = new Set([
  "BottomBar",
  "BottomBarActions",
  "GoalActions",
  "OnboardingActions",
  "OnboardingBottomBar",
  "PlanLinkStartBar",
  "StackedActions",
  "TaskActionBar",
  "TaskActions",
]);

const BAR_PROPS = new Set(["bar", "footer"]);

const ACTION = /^(?:a|button)$|(?:Button|Link)$/u;
const LOUD_VARIANT = /^(?:outline|secondary)$/u;
const LOUD_CLASS = /variant:\s*["'](?:outline|secondary)["']/u;
const HAND_STACK = /max-lg:flex-col/u;

function variant(opening) {
  const value = opening.attributes.find(
    (attr) => attr.type === "JSXAttribute" && attr.name.name === "variant",
  )?.value;

  const literal = value?.type === "JSXExpressionContainer" ? value.expression : value;
  return literal?.type === "Literal" ? String(literal.value) : "";
}

function inBar(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === "JSXElement" && BAR.has(elementName(parent.openingElement))) {
      return true;
    }

    if (parent.type === "JSXAttribute" && BAR_PROPS.has(parent.name.name)) {
      return true;
    }
  }

  return false;
}

export default defineRule({
  createOnce(context) {
    return {
      JSXOpeningElement(node) {
        const name = elementName(node);

        if (
          (name === "TaskActions" || name === "BottomBarActions") &&
          HAND_STACK.test(classSource(context, node))
        ) {
          context.report({ messageId: "stack", node });
          return;
        }

        if (!ACTION.test(name) || !inBar(node.parent)) {
          return;
        }

        if (LOUD_VARIANT.test(variant(node)) || LOUD_CLASS.test(classSource(context, node))) {
          context.report({ messageId: "loud", node });
        }
      },
    };
  },

  meta: {
    docs: {
      description: "On the way into a goal, a bar's other action is quiet words over the main one.",
    },
    messages: {
      loud: "A bar's other action on the way into a goal is quiet: `OnboardingSecondaryButton` or `ONBOARDING_ACTION_LINK_CLASS.other`, never an outlined button beside the main action (zoonk-design's other-action.md).",
      stack:
        "Stack a bar's two actions with `StackedActions` (`@zoonk/learn/onboarding/onboarding-frame`), the one piece that lays them out and spaces the quiet one, not with classes of your own.",
    },
    schema: [],
    type: "problem",
  },
});
