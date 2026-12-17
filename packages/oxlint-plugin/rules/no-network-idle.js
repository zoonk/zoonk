import { defineRule } from "@oxlint/plugins";

export default defineRule({
  createOnce(context) {
    return {
      Literal(node) {
        // oxlint-disable-next-line zoonk/no-network-idle -- The value this rule looks for.
        if (node.value === "networkidle") {
          context.report({ messageId: "networkIdle", node });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "A wait for a quiet network uses the watcher that reaches it on `next start`.",
    },
    messages: {
      networkIdle:
        "Wait with watchNetwork and waitForNetworkIdle (scripts/verify/network-quiet.mts): Chromium never reports a stale-while-revalidate background check as finished, and `next start` sends that header on prerendered pages and prefetches, so Playwright's networkidle never comes.",
    },
    schema: [],
    type: "problem",
  },
});
