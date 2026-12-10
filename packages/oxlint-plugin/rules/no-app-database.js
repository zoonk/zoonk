import { defineRule } from "@oxlint/plugins";

const CLIENT_EXPORTS = new Set(["prisma", "sql"]);

function importedName(specifier) {
  return specifier.imported.type === "Identifier"
    ? specifier.imported.name
    : specifier.imported.value;
}

export default defineRule({
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        if (node.source.value !== "@zoonk/db" || node.importKind === "type") {
          return;
        }

        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportNamespaceSpecifier") {
            context.report({ messageId: "database", node: specifier });
          } else if (
            specifier.type === "ImportSpecifier" &&
            specifier.importKind !== "type" &&
            CLIENT_EXPORTS.has(importedName(specifier))
          ) {
            context.report({ messageId: "database", node: specifier });
          }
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
