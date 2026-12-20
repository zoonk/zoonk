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
  "TaskActionBar",
  "TaskActions",
]);

const BAR_PROPS = new Set(["bar", "footer"]);

const LOUD_VARIANT = /^(?:outline|secondary)$/u;
const LOUD_CLASS = /variant:\s*["'](?:outline|secondary)["']/u;
/** A bar's own size: an action drawn this big is a bar's, even when a helper draws it outside one. */
const BAR_SIZE_CLASS = /size:\s*["']xl["']|TASK_WRAPPING_ACTION_CLASS/u;
const HAND_STACK = /max-lg:flex-col/u;

function literal(opening, key) {
  const value = opening.attributes.find(
    (attr) => attr.type === "JSXAttribute" && attr.name.name === key,
  )?.value;

  const expression = value?.type === "JSXExpressionContainer" ? value.expression : value;
  return expression?.type === "Literal" ? String(expression.value) : "";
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

        const classes = classSource(context, node);

        if (!LOUD_VARIANT.test(literal(node, "variant")) && !LOUD_CLASS.test(classes)) {
          return;
        }

        if (inBar(node.parent) || literal(node, "size") === "xl" || BAR_SIZE_CLASS.test(classes)) {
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
        "A quiet other action (`OnboardingSecondaryButton`, `ONBOARDING_ACTION_LINK_CLASS.other`) takes its own line over the main one by itself; don't stack a bar's actions with classes of your own.",
    },
    schema: [],
    type: "problem",
  },
});
