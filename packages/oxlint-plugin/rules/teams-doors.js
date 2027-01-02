import { defineRule } from "@oxlint/plugins";

const TEAMS_TABLE = /^(?:teams[A-Z]\w*|practice(?:Lines|Runs))$/u;
const TEAMS_SQL = /\b(?:teams_\w+|practice_(?:lines|runs))\b/u;
const DATABASE = "@zoonk/db";
const TRANSACTIONS = new Set(["transaction", "tx"]);
const SYSTEM_DOORS = new Set(["everyCompanyDb", "systemDb"]);
const SYSTEM_DOOR_FILE = /(?:^|\/)system-db$/u;

function findVariable(sourceCode, node) {
  for (let scope = sourceCode.getScope(node); scope; scope = scope.upper) {
    const variable = scope.set.get(node.name);

    if (variable) {
      return variable;
    }
  }

  return null;
}

/** A capability's door is called `db` too, so only the one a file imports is the plain client. */
function isPlainClient(sourceCode, node) {
  if (node.type !== "Identifier") {
    return false;
  }

  return (
    TRANSACTIONS.has(node.name) ||
    findVariable(sourceCode, node)?.defs.some(
      ({ node: imported, parent, type }) =>
        type === "ImportBinding" &&
        parent.source.value === DATABASE &&
        imported.imported?.name === "db",
    ) === true
  );
}

/** What a chain such as `tx.select().from()` starts from. */
function startOf(node) {
  if (node.type === "CallExpression") {
    return startOf(node.callee);
  }

  return node.type === "MemberExpression" ? startOf(node.object) : node;
}

function isTeamsTable(node) {
  return (
    node.type === "MemberExpression" &&
    !node.computed &&
    node.object.type === "Identifier" &&
    node.object.name === "tables" &&
    TEAMS_TABLE.test(node.property.name)
  );
}

function isRaw(node) {
  return (
    node.type === "MemberExpression" &&
    node.object.type === "Identifier" &&
    node.object.name === "sql" &&
    node.property.name === "raw"
  );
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
        if (isRaw(node.callee) && textsOf(node.arguments[0]).some((text) => TEAMS_SQL.test(text))) {
          context.report({ messageId: "raw", node });
        }

        if (
          node.callee.type === "MemberExpression" &&
          node.arguments.some(isTeamsTable) &&
          isPlainClient(context.sourceCode, startOf(node.callee))
        ) {
          context.report({ messageId: "door", node });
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
          node.object.type === "MemberExpression" &&
          node.object.property.name === "query" &&
          !node.computed &&
          TEAMS_TABLE.test(node.property.name) &&
          isPlainClient(context.sourceCode, node.object.object)
        ) {
          context.report({ messageId: "door", node });
        }
      },

      TaggedTemplateExpression(node) {
        if (
          node.tag.type === "Identifier" &&
          node.tag.name === "sql" &&
          (node.quasi.expressions.some(isTeamsTable) ||
            textsOf(node.quasi).some((text) => TEAMS_SQL.test(text)))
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
