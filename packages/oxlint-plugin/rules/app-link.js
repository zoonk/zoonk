import { defineRule } from "@oxlint/plugins";

export default defineRule({
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        if (node.source.value !== "next/link") {
          return;
        }

        for (const specifier of node.specifiers) {
          if (specifier.type === "ImportDefaultSpecifier") {
            context.report({ messageId: "appLink", node: specifier });
          }
        }
      },
    };
  },
  meta: {
    docs: { description: "An app's links use its own `Link`, which prefetches the whole page." },
    messages: {
      appLink:
        "Use the app's own Link (`@/components/link` in Admin, `@/i18n/navigation` in Brands, `@zoonk/learner-web/i18n/navigation` elsewhere): it prefetches the whole page. Next's loads only the shell every link to that route shares, so a page that reads its address opens on a skeleton.",
    },
    schema: [],
    type: "problem",
  },
});
