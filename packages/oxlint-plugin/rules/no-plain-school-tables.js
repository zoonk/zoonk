import { defineRule } from "@oxlint/plugins";

const SCHOOLS_CORE = /packages\/core\/src\/schools\//u;

/** The tables of `LOOKUP_MODELS`, which the ordinary connection may open. The others refuse it. */
const LOOKUP_TABLES = new Set([
  "lessonPins",
  "officialSchools",
  "schoolAgreements",
  "schoolDues",
  "schoolKeys",
  "schoolLogins",
  "schoolSessions",
  "schools",
]);

const PLAIN_CLIENTS = new Set(["db", "tx"]);

/** `tables` in `tables.schools`, and `db` in `db.query.schools`. */
function opensWithPlainClient({ object }) {
  return object.type === "Identifier"
    ? object.name === "tables"
    : object.type === "MemberExpression" &&
        object.property.name === "query" &&
        object.object.type === "Identifier" &&
        PLAIN_CLIENTS.has(object.object.name);
}

export default defineRule({
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        if (
          !SCHOOLS_CORE.test(context.filename) ||
          node.source.value !== "@zoonk/db" ||
          node.importKind === "type"
        ) {
          return;
        }

        for (const specifier of node.specifiers) {
          if (specifier.type !== "ImportSpecifier" || specifier.imported.name === "db") {
            context.report({ messageId: "client", node: specifier });
          }
        }
      },

      MemberExpression(node) {
        if (
          !SCHOOLS_CORE.test(context.filename) &&
          node.property.type === "Identifier" &&
          LOOKUP_TABLES.has(node.property.name) &&
          opensWithPlainClient(node)
        ) {
          context.report({ messageId: "lookup", node });
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "A school's records are reached through a capability, and its lookup tables from named files.",
    },
    messages: {
      client:
        "The plain client is refused on a school's tables, and holds a second connection inside a transaction. Take `db` or `reach` from defineSchoolRead, defineSchoolChange or defineSchoolList, or use workInSchool in a workflow's step (packages/core/src/schools/AGENTS.md). A file that must read a lookup table before the school is known is named in .oxlintrc.json, with the lead's yes.",
      lookup:
        "Only the files named in .oxlintrc.json open a school's lookup tables with the plain client, since nothing checks the person there. Call a capability in packages/core/src/schools instead.",
    },
    schema: [],
    type: "problem",
  },
});
