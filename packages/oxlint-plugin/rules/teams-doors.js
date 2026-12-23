import { defineRule } from "@oxlint/plugins";

const TEAMS_TABLE = /^(?:teams[A-Z]\w*|practice(?:Line|Run))$/u;
const TEAMS_SQL = /\b(?:teams_\w+|practice_(?:lines|runs))\b/u;
const PLAIN_CLIENTS = new Set(["prisma", "transaction", "tx"]);
const RAW_METHODS = new Set(["$executeRaw", "$queryRaw", "sql"]);
const RAW_CALLS = new Set(["$executeRawUnsafe", "$queryRawUnsafe", "raw"]);
const SYSTEM_DOORS = new Set(["everyCompanyDb", "systemDb"]);
const SYSTEM_DOOR_FILE = /(?:^|\/)system-db$/u;

function nameOf(node) {
  return node.type === "MemberExpression" ? nameOf(node.property) : node.name;
}

function textsOf(node) {
  if (node?.type === "TemplateLiteral") {
    return node.quasis.map(({ value }) => value.raw);
  }

  return node?.type === "Literal" && typeof node.value === "string" ? [node.value] : [];
}

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        if (
          RAW_CALLS.has(nameOf(node.callee)) &&
          textsOf(node.arguments[0]).some((text) => TEAMS_SQL.test(text))
        ) {
          context.report({ messageId: "raw", node });
        }
      },

      ImportDeclaration(node) {
        if (node.importKind === "type" || !SYSTEM_DOOR_FILE.test(node.source.value)) {
          return;
        }

        for (const specifier of node.specifiers) {
          if (
            specifier.importKind !== "type" &&
            (specifier.type !== "ImportSpecifier" || SYSTEM_DOORS.has(specifier.imported.name))
          ) {
            context.report({ messageId: "system", node: specifier });
          }
        }
      },

      MemberExpression(node) {
        if (
          node.object.type === "Identifier" &&
          PLAIN_CLIENTS.has(node.object.name) &&
          !node.computed &&
          TEAMS_TABLE.test(node.property.name)
        ) {
          context.report({ messageId: "door", node });
        }
      },

      TaggedTemplateExpression(node) {
        if (
          RAW_METHODS.has(nameOf(node.tag)) &&
          textsOf(node.quasi).some((text) => TEAMS_SQL.test(text))
        ) {
          context.report({ messageId: "raw", node });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "The tables of a company that trains its people open only through the doors that say whose they are.",
    },
    messages: {
      door: "The plain client forgets whose rows these are. Take `db` from defineTeamsRead, defineTeamsChange, defineOwnRead or defineOwnChange, which adds the company and cuts it to whoever is asking (packages/core/src/teams/AGENTS.md).",
      raw: "Raw SQL on these tables skips what the doors add. Use the door's reads, or add the file to the list of `zoonk/teams-doors` in .oxlintrc.json, with the company in every condition and the lead's yes.",
      system:
        "The system's door has a company's tables and people's own together, so only the files named in .oxlintrc.json open it: what joins the two, and what nobody asked for by hand. A capability uses the `db` it's given (packages/core/src/teams/AGENTS.md).",
    },
    schema: [],
    type: "problem",
  },
});
