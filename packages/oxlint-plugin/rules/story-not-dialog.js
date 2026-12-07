import { defineRule } from "@oxlint/plugins";

const DIALOG = /^@zoonk\/ui\/components\/dialog$/u;

export default defineRule({
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        if (
          DIALOG.test(node.source.value) &&
          !/\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(context.filename)
        ) {
          context.report({ messageId: "dialog", node: node.source });
        }
      },
    };
  },

  meta: {
    docs: { description: "A task's end is a story screen, never a full-screen dialog." },
    messages: {
      dialog:
        "`Dialog` covers the screen, which only the command palette and the zoom of a mind map or a thematic map do. What a task earned (a result, a level, a belt, a certificate) is a screen of its story: `Stage` inside `Story` or `ResultStory` (`@zoonk/learn/session/story`). A detail opens in `DetailsDrawer`, and a question that needs a yes is an `AlertDialog`.",
    },
    schema: [],
    type: "problem",
  },
});
