import { defineRule } from "@oxlint/plugins";

const CONTRACT_TABLES = new Set(["contractPayments", "organizationContracts"]);
const CONTRACT_SQL = /\b(?:contract_payments|organization_contracts)\b/u;

/**
 * A contract's row says what was agreed, and not whether it runs, where it stops or what's asked for it: that
 * depends on the others and on the day. Each place that worked it out by itself was right until a contract was
 * replaced, and then told somebody another day or another amount.
 */
export default defineRule({
  create: (context) => ({
    MemberExpression(node) {
      if (!node.computed && CONTRACT_TABLES.has(node.property.name)) {
        context.report({ messageId: "readContracts", node });
      }
    },
    TemplateElement(node) {
      if (CONTRACT_SQL.test(node.value.raw)) {
        context.report({ messageId: "readContracts", node });
      }
    },
  }),
  meta: {
    docs: { description: "Keep contracts' rows inside core's contracts folder" },
    messages: {
      readContracts:
        "Use readContracts from @zoonk/core/contracts/read-contracts: a row doesn't say when a contract runs, where it stops or what's asked for it, since that depends on the others and on the day.",
    },
    type: "problem",
  },
});
