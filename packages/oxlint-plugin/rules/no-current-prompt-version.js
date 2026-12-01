import { defineRule } from "@oxlint/plugins";

const PROMPT_VERSION_MODULE = "@zoonk/utils/prompt-version";

function isAiModule(source) {
  return source === "@zoonk/ai" || source.startsWith("@zoonk/ai/");
}

function importedName(specifier) {
  if (specifier.type !== "ImportSpecifier") {
    return null;
  }

  return specifier.imported.type === "Identifier"
    ? specifier.imported.name
    : specifier.imported.value;
}

function isValueImport(node, specifier) {
  return node.importKind !== "type" && specifier.importKind !== "type";
}

export default defineRule({
  createOnce(context) {
    return {
      ImportDeclaration(node) {
        const source = node.source.value;

        if (source === PROMPT_VERSION_MODULE && node.importKind !== "type") {
          context.report({ messageId: "version", node });
          return;
        }

        if (!isAiModule(source)) {
          return;
        }

        for (const specifier of node.specifiers) {
          if (isValueImport(node, specifier) && /version/iu.test(importedName(specifier) ?? "")) {
            context.report({ messageId: "version", node: specifier });
          }
        }
      },
    };
  },
  meta: {
    docs: {
      description:
        "Stored content is reused whatever prompt version wrote it, so only the AI package computes one.",
    },
    messages: {
      version:
        "Don't compute the current prompt version here: stored content, saved drafts and skips are reused whatever prompt version wrote them, so a prompt change never makes anything run or rewrite again on its own. To redo older content, a staff person fixes it on purpose (.agents/guides/stored-content.md).",
    },
    schema: [],
    type: "problem",
  },
});
