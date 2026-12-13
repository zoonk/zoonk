import { defineRule } from "@oxlint/plugins";

const DECIDES = /^(?:reportFailure|logWarning|report[A-Z]\w*|unstable_rethrow)$/u;

function calleeName(callee) {
  if (callee.type === "Identifier") {
    return callee.name;
  }

  if (callee.type === "MemberExpression" && !callee.computed) {
    return callee.property.name;
  }

  return null;
}

function decides(node) {
  if (!node || typeof node.type !== "string") {
    return false;
  }

  if (node.type === "ThrowStatement") {
    return true;
  }

  if (node.type === "CallExpression" && DECIDES.test(calleeName(node.callee) ?? "")) {
    return true;
  }

  return Object.entries(node).some(([field, value]) => {
    if (field === "parent") {
      return false;
    }

    return Array.isArray(value) ? value.some((child) => decides(child)) : decides(value);
  });
}

function isClientFile(program) {
  return program.body.some(
    (statement) => statement.type === "ExpressionStatement" && statement.directive === "use client",
  );
}

function isCatchCall(node) {
  return (
    node.callee.type === "MemberExpression" &&
    !node.callee.computed &&
    node.callee.property.name === "catch"
  );
}

function omitsError(pattern) {
  return (
    pattern?.type === "ObjectPattern" &&
    !pattern.properties.some(
      (property) =>
        property.type === "Property" &&
        property.key.type === "Identifier" &&
        property.key.name === "error",
    )
  );
}

function isSafeAsyncCall(node) {
  const call = node?.type === "AwaitExpression" ? node.argument : node;
  return call?.type === "CallExpression" && calleeName(call.callee) === "safeAsync";
}

export default defineRule({
  createOnce(context) {
    let client = false;

    return {
      CallExpression(node) {
        if (client) {
          return;
        }

        if (isCatchCall(node)) {
          const [handler] = node.arguments;

          if (!handler || !("body" in handler) || !decides(handler.body)) {
            context.report({ messageId: "silent", node: handler ?? node });
          }

          return;
        }

        if (
          node.callee.type === "MemberExpression" &&
          node.callee.object.type === "Identifier" &&
          node.callee.object.name === "Promise" &&
          node.callee.property.name === "allSettled"
        ) {
          context.report({ messageId: "allSettled", node });
        }
      },

      CatchClause(node) {
        if (!client && !decides(node.body)) {
          context.report({ messageId: "silent", node });
        }
      },

      Program(node) {
        client = isClientFile(node);
      },

      VariableDeclarator(node) {
        if (!client && isSafeAsyncCall(node.init) && omitsError(node.id)) {
          context.report({ messageId: "safeAsync", node: node.id });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "Server code that catches a failure decides it: rethrow, report or recover.",
    },
    messages: {
      allSettled:
        "A rejected branch of Promise.allSettled disappears unless something reads it. Use the shared settle helper, which reports each rejected branch by name, or disable this line with why every rejection is expected.",
      safeAsync:
        "Read `error` from safeAsync and decide it: rethrow, reportFailure, or logWarning with the fallback that served the learner. Ignoring it hides the failure from everyone.",
      silent:
        "A caught failure must be decided here: rethrow it, call reportFailure when a learner or promised work lost out, or logWarning when the code recovered. If the failure is expected and harmless, disable this line with why.",
    },
    schema: [],
    type: "problem",
  },
});
