import { defineRule } from "@oxlint/plugins";

const OUTLINE_WIDTH = /^focus-visible:outline-(?:[1-9]\d*|\[\d+(?:\.\d+)?(?:px|rem|em)\])$/u;
const OUTLINE_STYLE = /^focus-visible:outline-(?:solid|dashed|dotted|double)$/u;
const CLASS_FUNCTIONS = new Set(["clsx", "cn", "twMerge"]);

function staticText(node) {
  if (node.type === "Literal" && typeof node.value === "string") {
    return node.value;
  }

  if (node.type === "TemplateLiteral" && node.expressions.length === 0) {
    return node.quasis[0].value.cooked ?? "";
  }

  return "";
}

function isClassFunction(node) {
  return node?.type === "CallExpression" && CLASS_FUNCTIONS.has(node.callee.name);
}

export default defineRule({
  createOnce(context) {
    function check(node, text) {
      const classes = text.split(/\s+/u);

      if (
        (classes.includes("outline-none") || classes.includes("outline-hidden")) &&
        classes.some((token) => OUTLINE_WIDTH.test(token)) &&
        !classes.some((token) => OUTLINE_STYLE.test(token))
      ) {
        context.report({ messageId: "outlineStyle", node });
      }
    }

    function checkString(node) {
      if (!isClassFunction(node.parent)) {
        check(node, staticText(node));
      }
    }

    return {
      CallExpression(node) {
        if (isClassFunction(node)) {
          check(node, node.arguments.map((argument) => staticText(argument)).join(" "));
        }
      },
      Literal: checkString,
      TemplateLiteral: checkString,
    };
  },
  meta: {
    docs: { description: "Ensure a focus-visible outline can draw after outline-none." },
    messages: {
      outlineStyle:
        "Add focus-visible:outline-solid. outline-none and outline-hidden hide the outline even when focus-visible sets its width.",
    },
    schema: [],
    type: "problem",
  },
});
