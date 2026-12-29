import { defineRule } from "@oxlint/plugins";

const HYPHENS = /(?:^|[\s:])hyphens-auto!?(?:\s|$)/u;
const LIMIT = /\[hyphenate-limit-chars:/u;

export default defineRule({
  createOnce(context) {
    function check(node, text) {
      if (HYPHENS.test(text) && !LIMIT.test(text)) {
        context.report({ messageId: "bare", node });
      }
    }

    return {
      Literal(node) {
        if (typeof node.value === "string") {
          check(node, node.value);
        }
      },
      TemplateElement(node) {
        check(node, node.value.cooked ?? "");
      },
    };
  },
  meta: {
    docs: { description: "Only words too long for their line are hyphenated." },
    messages: {
      bare: 'Use long-words on a title, or narrow-words in a narrow box. `hyphens-auto` alone splits any word at a line\'s end ("pla-no"), even one that fits on the next line.',
    },
    schema: [],
    type: "problem",
  },
});
