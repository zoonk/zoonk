import { defineRule } from "@oxlint/plugins";

const NOTE = "Start free, no account needed.";

/** The piece, and a course's start, where a guest who can still start one reads it too. */
const WRITERS =
  /(?:^|\/)(?:components\/public\/start-free-note\.tsx|\(onboarding\)\/start\/course\/\[courseId\]\/page\.tsx)$/u;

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
