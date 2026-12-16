import { defineRule } from "@oxlint/plugins";

const NOTE = "Start free, no account needed.";

/** The piece, and onboarding, whose own screens decide when a guest reads it. */
const WRITERS = /(?:^|\/)(?:components\/public\/start-free-note\.tsx$|\(onboarding\)\/)/u;

export default defineRule({
  createOnce(context) {
    return {
      Literal(node) {
        if (node.value === NOTE && !WRITERS.test(context.filename)) {
          context.report({ messageId: "note", node });
        }
      },
    };
  },
  meta: {
    docs: { description: "The line under a public page's start is drawn by `StartFreeNote`." },
    messages: {
      note: "Draw this line with `StartFreeNote` (`@/components/public/start-free-note`): only a visitor reads it, since a learner has an account and a guest's start can ask for one.",
    },
    schema: [],
    type: "problem",
  },
});
