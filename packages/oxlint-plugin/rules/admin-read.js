import { defineRule } from "@oxlint/plugins";

const GUARD = "requireAdminRouteAccess";

function getStatements({ body }) {
  return body.type === "BlockStatement" ? body.body : [];
}

function isGuarded(node) {
  const [directive, guard] = getStatements(node);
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
  const last = getStatements(node).at(-1);
  const returned = last?.type === "ReturnStatement" ? last.argument : null;
  const call = returned?.type === "AwaitExpression" ? returned.argument : returned;
  return call?.type === "CallExpression" && guarded.has(call.callee.name);
}

/** The functions a statement declares, arrow functions included, each with its name's node. */
function getFunctions(statement) {
  const exported = statement.type === "ExportNamedDeclaration";
  const declaration = exported ? statement.declaration : statement;

  if (declaration?.type === "FunctionDeclaration") {
    return [{ exported, id: declaration.id, node: declaration }];
  }

  return declaration?.type === "VariableDeclaration"
    ? declaration.declarations
        .filter(({ init }) => init?.type === "ArrowFunctionExpression")
        .map(({ id, init }) => ({ exported, id, node: init }))
    : [];
}

function returnsPromise({ async, generator, returnType }) {
  return !generator && (async || returnType?.typeAnnotation.typeName?.name === "Promise");
}

export default defineRule({
  createOnce(context) {
    return {
      Program(program) {
        const functions = program.body.flatMap((statement) => getFunctions(statement));

        const guarded = new Set(
          functions.flatMap(({ id, node }) => (isGuarded(node) ? [id.name] : [])),
        );

        for (const { exported, id, node } of functions) {
          if (exported && returnsPromise(node) && !isGuarded(node) && !handsOver(node, guarded)) {
            context.report({ messageId: "adminRead", node: id });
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
