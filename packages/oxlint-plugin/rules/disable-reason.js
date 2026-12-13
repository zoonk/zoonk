import { defineRule } from "@oxlint/plugins";

const DISABLE = /^\s*(?:eslint|oxlint)-disable(?:-next-line|-line)?\s/u;
const REASON = /\s--\s*\S/u;
const LINE_PREFIX = /^\s*\*/gmu;

export default defineRule({
  createOnce(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (
            DISABLE.test(comment.value) &&
            !REASON.test(comment.value.replaceAll(LINE_PREFIX, ""))
          ) {
            context.report({ loc: comment.loc, messageId: "reason" });
          }
        }
      },
    };
  },
  meta: {
    docs: { description: "A rule is turned off only with the reason the code can't comply." },
    messages: {
      reason:
        "Change the code so the rule passes. When it truly can't, say why after ` -- ` on this directive, such as `no-await-in-loop -- Each answer decides the next question.` A loop of independent awaits takes `Promise.all`, one batched query or `inWaves` from `@zoonk/utils/waves` instead.",
    },
    schema: [],
    type: "suggestion",
  },
});
