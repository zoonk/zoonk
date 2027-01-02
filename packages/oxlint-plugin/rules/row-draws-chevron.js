import { defineRule } from "@oxlint/plugins";
import { elementName } from "../utils/jsx.js";

export default defineRule({
  createOnce(context) {
    return {
      JSXElement(node) {
        if (elementName(node.openingElement) !== "RowChevron") {
          return;
        }

        for (let parent = node.parent; parent; parent = parent.parent) {
          if (
            parent.type === "JSXElement" &&
            elementName(parent.openingElement) === "ListRowTrailing"
          ) {
            context.report({ messageId: "row", node });
            return;
          }
        }
      },
    };
  },

  meta: {
    docs: { description: "A row draws its own chevron, one gap after its value." },
    messages: {
      row: "Put `ListRowTrailing` last inside the row and leave the chevron out: `ListRowLink` and `ListRowButton` draw it, one gap after the value.",
    },
    schema: [],
    type: "problem",
  },
});
