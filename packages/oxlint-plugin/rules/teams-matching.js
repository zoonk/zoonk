import { defineRule } from "@oxlint/plugins";

const TEAMS_TABLE = /^(?:teams[A-Z]\w*|practice(?:Lines|Runs))$/u;
const DATABASE = "@zoonk/db";

/** Reads go through the doors, so only a condition built by hand can miss what "still there" means. */
export default defineRule({
  createOnce(context) {
    let plain = new Set();

    return {
      ImportDeclaration(node) {
        if (node.source.value !== DATABASE) {
          return;
        }

        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportSpecifier" && specifier.imported.name === "matching") {
            plain.add(specifier.local.name);
          }
        }
      },

      MemberExpression(node) {
        if (
          node.object.type === "Identifier" &&
          plain.has(node.object.name) &&
          !node.computed &&
          TEAMS_TABLE.test(node.property.name)
        ) {
          context.report({ messageId: "plain", node });
        }
      },

      before() {
        plain = new Set();
      },
    };
  },
  meta: {
    docs: {
      description: "A condition on a company's tables means what the same filter means in a read.",
    },
    messages: {
      plain:
        "With the plain `matching`, somebody whose last day passed is still there until our job ends their stay. Import `matching` from packages/core/src/teams/access/matching.ts.",
    },
    schema: [],
    type: "problem",
  },
});
