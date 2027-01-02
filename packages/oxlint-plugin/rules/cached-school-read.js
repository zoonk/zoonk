import { defineRule } from "@oxlint/plugins";

const READ = "askSchool";
const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionDeclaration", "FunctionExpression"]);

const isRead = (node) => node?.type === "Identifier" && node.name === READ;

function isCached({ body }) {
  const [first] = body?.type === "BlockStatement" ? body.body : [];
  return first?.type === "ExpressionStatement" && first.expression.value === "use cache: private";
}

function isInsideCached(node) {
  for (let { parent } = node; parent; { parent } = parent) {
    if (FUNCTIONS.has(parent.type) && isCached(parent)) {
      return true;
    }
  }

  return false;
}

export default defineRule({
  createOnce(context) {
    const check = (node) => {
      if (isRead(node) && !isInsideCached(node)) {
        context.report({ messageId: "outside", node });
      }
    };

    return {
      AssignmentPattern: ({ right }) => check(right),
      CallExpression: ({ arguments: handed, callee }) =>
        [callee, ...handed].forEach((one) => check(one)),
      Property: ({ value }) => check(value),
    };
  },
  meta: {
    docs: {
      description: "A school's read that tags itself runs only in a function the browser may keep.",
    },
    messages: {
      outside:
        '`askSchool` tags what it reads, and that throws outside a cached function. A page hides it while whoever calls this is cached, and a phone or a download gets an error. Start this function with `"use cache: private";`, or use `askSchoolNow` in an action, which keeps nothing. A helper for both takes which one as `ask`, with no default.',
    },
    schema: [],
    type: "problem",
  },
});
