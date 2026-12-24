import { defineRule } from "@oxlint/plugins";

const DATABASE = "@zoonk/db";
const CLIENT_EXPORTS = new Set(["executeSql", "prisma", "queryRows", "Sql", "sql", "sqlName"]);

function moduleName(node) {
  return node.type === "Identifier" ? node.name : node.value;
}

function isClientSpecifier(specifier, nameNode) {
  return specifier.importKind !== "type" && specifier.exportKind !== "type"
    ? CLIENT_EXPORTS.has(moduleName(nameNode))
    : false;
}

export default defineRule({
  createOnce(context) {
    return {
      ExportAllDeclaration(node) {
        if (node.source.value === DATABASE && node.exportKind !== "type") {
          context.report({ messageId: "database", node });
        }
      },

      ExportNamedDeclaration(node) {
        if (node.source?.value !== DATABASE || node.exportKind === "type") {
          return;
        }

        for (const specifier of node.specifiers) {
          if (isClientSpecifier(specifier, specifier.local)) {
            context.report({ messageId: "database", node: specifier });
          }
        }
      },

      ImportDeclaration(node) {
        if (node.source.value !== DATABASE || node.importKind === "type") {
          return;
        }

        for (const specifier of node.specifiers) {
          if (
            specifier.type === "ImportNamespaceSpecifier" ||
            (specifier.type === "ImportSpecifier" &&
              isClientSpecifier(specifier, specifier.imported))
          ) {
            context.report({ messageId: "database", node: specifier });
          }
        }
      },

      ImportExpression(node) {
        if (node.source.type === "Literal" && node.source.value === DATABASE) {
          context.report({ messageId: "database", node });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "Apps reach the database through core capabilities, never the Prisma client.",
    },
    messages: {
      database:
        "Core owns persistence: call a core capability that reads or writes this, adding a leaf in packages/core if none fits, so the web, the API, the native apps and workflows share one rule. Types and enums from @zoonk/db are fine (packages/core/AGENTS.md#capability-boundaries).",
    },
    schema: [],
    type: "problem",
  },
});
