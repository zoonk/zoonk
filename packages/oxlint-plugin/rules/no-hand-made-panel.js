import { defineRule } from "@oxlint/plugins";
import { isTest } from "../utils/is-test.js";
import { literalProp } from "../utils/jsx.js";

export default defineRule({
  createOnce(context) {
    return {
      JSXOpeningElement(node) {
        const path = context.filename.replaceAll("\\", "/");

        if (path.includes("/packages/ui/") || isTest(context)) {
          return;
        }

        if (["dialog", "alertdialog"].includes(literalProp(node, "role"))) {
          context.report({ messageId: "panel", node });
        }
      },
    };
  },
  meta: {
    docs: { description: "Dialog roles belong to the shared overlay pieces." },
    messages: {
      panel:
        "Use the shared Drawer, Dialog, AlertDialog or SidePanel piece instead of assigning a dialog role here.",
    },
    schema: [],
    type: "problem",
  },
});
