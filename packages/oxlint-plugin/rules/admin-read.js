import { defineRule } from "@oxlint/plugins";

const GUARD = "requireAdminRouteAccess";

function isGuarded({ body }) {
  const [directive, guard] = body.body;
  const call = guard?.type === "ExpressionStatement" ? guard.expression : null;

  return (
    directive?.type === "ExpressionStatement" &&
    directive.expression.value === "use cache: private" &&
    call?.type === "AwaitExpression" &&
    call.argument.type === "CallExpression" &&
    call.argument.callee.name === GUARD
  );
}

/** A read that takes an object hands its fields to a cached one beside it, whose arguments are its key. */
function handsOver(node, guarded) {
  const last = node.body.body.at(-1);
  const returned = last?.type === "ReturnStatement" ? last.argument : null;
  const call = returned?.type === "AwaitExpression" ? returned.argument : returned;
  return call?.type === "CallExpression" && guarded.has(call.callee.name);
}

export default defineRule({
  createOnce(context) {
    return {
      Program(program) {
        const functions = program.body.flatMap((statement) => {
          const exported = statement.type === "ExportNamedDeclaration";
          const node = exported ? statement.declaration : statement;
          return node?.type === "FunctionDeclaration" ? [{ exported, node }] : [];
        });

        const guarded = new Set(
          functions.flatMap(({ node }) => (isGuarded(node) ? [node.id.name] : [])),
        );

        for (const { exported, node } of functions) {
          if (
            exported &&
            node.async &&
            !node.generator &&
            !isGuarded(node) &&
            !handsOver(node, guarded)
          ) {
            context.report({ messageId: "adminRead", node: node.id });
          }
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "An Admin read checks for staff and is kept for the browser, so a prefetch holds it.",
    },
    messages: {
      adminRead:
        'Start this read with `"use cache: private";` and `await requireAdminRouteAccess();`. Pages render without waiting for the layout\'s staff check, so each read makes it, and a read outside a cache never rides in a prefetch, so its page opens on a skeleton. A helper only other reads call goes in `_utils`.',
    },
    schema: [],
    type: "problem",
  },
});
