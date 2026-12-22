import { defineRule } from "@oxlint/plugins";

/** `FormData` gives each field as text or a file, which TypeScript already makes the action tell apart. */
const UNCHECKED_TYPES = new Set(["FormData", "Unchecked"]);

const FUNCTIONS = new Set([
  "ArrowFunctionExpression",
  "FunctionDeclaration",
  "FunctionExpression",
]);

function isServerDirective(statement) {
  return statement.type === "ExpressionStatement" && statement.directive === "use server";
}

function isUncheckedType(typeNode) {
  return (
    typeNode?.type === "TSUnknownKeyword" ||
    (typeNode?.type === "TSTypeReference" &&
      typeNode.typeName.type === "Identifier" &&
      UNCHECKED_TYPES.has(typeNode.typeName.name))
  );
}

function isSafeParam(param) {
  if (param.type === "AssignmentPattern") {
    return isSafeParam(param.left);
  }

  return (
    param.type === "Identifier" &&
    (param.name.startsWith("_") || isUncheckedType(param.typeAnnotation?.typeAnnotation))
  );
}

function isType(node) {
  return (
    node.exportKind === "type" ||
    node.declaration?.type === "TSInterfaceDeclaration" ||
    node.declaration?.type === "TSTypeAliasDeclaration"
  );
}

export default defineRule({
  createOnce(context) {
    let isActionFile;

    function checkParams(node) {
      for (const param of node.params) {
        if (!isSafeParam(param)) {
          context.report({ messageId: "unchecked", node: param });
        }
      }
    }

    function checkExported(node) {
      if (node && FUNCTIONS.has(node.type)) {
        checkParams(node);
      } else {
        context.report({ messageId: "hidden", node });
      }
    }

    function checkInline(node) {
      if (node.body?.type === "BlockStatement" && node.body.body.some(isServerDirective)) {
        checkParams(node);
      }
    }

    return {
      ArrowFunctionExpression: checkInline,

      ExportAllDeclaration(node) {
        if (isActionFile && !isType(node)) {
          context.report({ messageId: "hidden", node });
        }
      },

      ExportDefaultDeclaration(node) {
        if (isActionFile) {
          checkExported(node.declaration);
        }
      },

      ExportNamedDeclaration(node) {
        if (!isActionFile || isType(node)) {
          return;
        }

        if (node.declaration?.type === "VariableDeclaration") {
          for (const { init } of node.declaration.declarations) {
            checkExported(init);
          }
        } else if (node.declaration) {
          checkExported(node.declaration);
        } else if (node.specifiers.some((specifier) => specifier.exportKind !== "type")) {
          context.report({ messageId: "hidden", node });
        }
      },

      FunctionDeclaration: checkInline,
      FunctionExpression: checkInline,

      Program(node) {
        isActionFile = node.body.some(isServerDirective);
      },
    };
  },
  meta: {
    docs: {
      description: "A Server Action's arguments stay unusable until something checks them.",
    },
    messages: {
      hidden:
        "Declare the Server Action here as a function, so what it takes from the browser can be checked in this file.",
      unchecked:
        "Anyone can call a Server Action with any value, and an object sent where an id belongs becomes a filter in a query. Type this argument `Unchecked<…>` from @zoonk/utils/unchecked (callers keep their types), then parse it with a schema or `isUuid` before using it (.agents/guides/web-actions.md).",
    },
    schema: [],
    type: "problem",
  },
});
