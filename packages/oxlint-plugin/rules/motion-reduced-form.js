import { defineRule } from "@oxlint/plugins";

const OFF_TOKEN =
  /(?<![\w-])(?:duration-\d|duration-\[|ease-\[|animate-\[|animate-(?:ping|pulse|bounce)(?![\w-]))/u;

const REDUCED_CLASS = /motion-(?:safe|reduce):/u;
const REDUCED_SCRIPT = /readDuration|prefers-reduced-motion|useReducedMotion/u;
const HOLDS_CLASSES = new Set(["CallExpression", "JSXAttribute", "VariableDeclarator"]);

function isTest(context) {
  return /\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(context.filename);
}

/** The class list a string is part of: `cn(…)`'s arguments, an attribute, a constant. */
function classList(context, node) {
  let holder = node;

  while (holder.parent && !HOLDS_CLASSES.has(holder.type)) {
    holder = holder.parent;
  }

  return context.sourceCode.getText(holder);
}

export default defineRule({
  createOnce(context) {
    function checkClasses(node, text) {
      if (
        typeof text === "string" &&
        OFF_TOKEN.test(text) &&
        !isTest(context) &&
        !REDUCED_CLASS.test(classList(context, node))
      ) {
        context.report({ messageId: "classes", node });
      }
    }

    return {
      CallExpression(node) {
        const { callee } = node;

        if (
          callee.type === "MemberExpression" &&
          !callee.computed &&
          callee.property.name === "animate" &&
          !isTest(context) &&
          !REDUCED_SCRIPT.test(context.sourceCode.text)
        ) {
          context.report({ messageId: "script", node: callee.property });
        }
      },
      Literal(node) {
        checkClasses(node, node.value);
      },
      TemplateElement(node) {
        checkClasses(node, node.value.cooked);
      },
    };
  },

  meta: {
    docs: { description: "Every motion has a reduced-motion form." },
    messages: {
      classes:
        "This motion has no reduced form. Use the motion tokens (`duration-quick`, `duration-base`, `animate-pop`, `animate-settle`, `animate-fill`: `/design/motion` lists them), which turn still under Reduce Motion on their own; or put `motion-safe:` on the classes that move, or `motion-reduce:` on the still state, in the same class list.",
      script:
        "This animation has no reduced form. Time it with `readDuration` (`@zoonk/ui/lib/motion`) on a token that is 0 under Reduce Motion (`fill`, `pop`, `settle`, `burst`, `frame`), or check `prefers-reduced-motion` first and show the finished state.",
    },
    schema: [],
    type: "problem",
  },
});
