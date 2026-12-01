import { defineRule } from "@oxlint/plugins";

const PROMPT_VERSION_MODULE = "@zoonk/utils/prompt-version";
const VERSION_NAME = /version/iu;

function isAiModule(source) {
  return source === "@zoonk/ai" || source.startsWith("@zoonk/ai/");
}

function isWatchedModule(source) {
  return typeof source === "string" && (source === PROMPT_VERSION_MODULE || isAiModule(source));
}

function nameOf(node) {
  if (!node) {
    return null;
  }

  return node.type === "Identifier" ? node.name : node.value;
}

function propertyName(node) {
  if (!node.computed) {
    return nameOf(node.property);
  }

  return node.property.type === "Literal" && typeof node.property.value === "string"
    ? node.property.value
    : null;
}

function isTypeOnly(node) {
  return node.importKind === "type" || node.exportKind === "type";
}

function importedSource(init) {
  const call = init?.type === "AwaitExpression" ? init.argument : init;
  return call?.type === "ImportExpression" ? call.source.value : null;
}

/** The binding a version is read from: `x.promptVersion` or `x().promptVersion`. */
function readRoot(object) {
  const target = object.type === "CallExpression" ? object.callee : object;
  return target.type === "Identifier" ? target.name : null;
}

export default defineRule({
  createOnce(context) {
    let aiBindings = new Set();

    return {
      before() {
        aiBindings = new Set();
      },

      ExportNamedDeclaration(node) {
        if (!node.source || !isAiModule(node.source.value) || isTypeOnly(node)) {
          return;
        }

        for (const specifier of node.specifiers) {
          if (!isTypeOnly(specifier) && VERSION_NAME.test(nameOf(specifier.local) ?? "")) {
            context.report({ messageId: "version", node: specifier });
          }
        }
      },

      ImportDeclaration(node) {
        const source = node.source.value;

        if (!isWatchedModule(source) || isTypeOnly(node)) {
          return;
        }

        if (source === PROMPT_VERSION_MODULE) {
          context.report({ messageId: "version", node });
          return;
        }

        for (const specifier of node.specifiers.filter((item) => !isTypeOnly(item))) {
          aiBindings.add(specifier.local.name);

          if (VERSION_NAME.test(nameOf(specifier.imported) ?? "")) {
            context.report({ messageId: "version", node: specifier });
          }
        }
      },

      MemberExpression(node) {
        if (
          VERSION_NAME.test(propertyName(node) ?? "") &&
          (aiBindings.has(readRoot(node.object)) || isAiModule(importedSource(node.object) ?? ""))
        ) {
          context.report({ messageId: "version", node });
        }
      },

      VariableDeclarator(node) {
        const source = importedSource(node.init);

        if (!isWatchedModule(source)) {
          return;
        }

        if (source === PROMPT_VERSION_MODULE) {
          context.report({ messageId: "version", node });
          return;
        }

        if (node.id.type === "Identifier") {
          aiBindings.add(node.id.name);
          return;
        }

        if (node.id.type !== "ObjectPattern") {
          return;
        }

        for (const property of node.id.properties) {
          if (property.type === "Property" && property.value.type === "Identifier") {
            aiBindings.add(property.value.name);
          }

          if (property.type === "Property" && VERSION_NAME.test(nameOf(property.key) ?? "")) {
            context.report({ messageId: "version", node: property });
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
