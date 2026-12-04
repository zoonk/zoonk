import { defineRule } from "@oxlint/plugins";

function isDisableProperty(property) {
  const key = property.type === "Property" ? property.key : null;
  const name = key?.type === "Identifier" ? key.name : key?.value;
  return typeof name === "string" && name.startsWith("unstable_disable");
}

const WRAPPERS = new Set([
  "ParenthesizedExpression",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
]);

/** `false as const` or `{ ... } satisfies Instant` is still the value Next reads. */
function unwrap(node) {
  return node && WRAPPERS.has(node.type) ? unwrap(node.expression) : node;
}

function exportedConstant(statement, name) {
  if (
    statement.type !== "ExportNamedDeclaration" ||
    statement.declaration?.type !== "VariableDeclaration"
  ) {
    return null;
  }

  const declarator = statement.declaration.declarations.find(
    ({ id }) => id.type === "Identifier" && id.name === name,
  );

  return unwrap(declarator?.init);
}

/**
 * A page static through navigation is one answer written before it's served. A `Suspense` around
 * its params would ship its skeleton in that HTML, which a slow first visit shows, so it reads them
 * outside any boundary and links prefetch it in full instead.
 */
function isNavigationStatic(program) {
  return program.body.some((statement) => {
    const init = exportedConstant(statement, "ensureStatic");
    return init?.type === "Literal" && init.value === "navigation";
  });
}

function isInstantOptOut(declarator, navigationStatic) {
  if (declarator.id.type !== "Identifier" || declarator.id.name !== "instant") {
    return false;
  }

  const init = unwrap(declarator.init);

  if (init?.type === "Literal") {
    return init.value === false && !navigationStatic;
  }

  return init?.type === "ObjectExpression" && init.properties.some(isDisableProperty);
}

export default defineRule({
  createOnce(context) {
    let navigationStatic = false;

    return {
      Program(node) {
        navigationStatic = isNavigationStatic(node);
      },
      ExportNamedDeclaration(node) {
        if (node.declaration?.type !== "VariableDeclaration") {
          return;
        }

        for (const declarator of node.declaration.declarations) {
          if (isInstantOptOut(declarator, navigationStatic)) {
            context.report({ messageId: "optOut", node: declarator });
          }
        }
      },
    };
  },
  meta: {
    docs: {
      description: "Every navigation is instant, so no page or layout turns off Next's check.",
    },
    messages: {
      optOut:
        'Next\'s dev overlay offers `instant = false` ("allow a blocking route"), but every navigation here is instant, so fix what blocks it instead: read `params`, `searchParams`, cookies or uncached data inside a `<Suspense>` whose fallback is the page\'s skeleton, cache shared reads with `"use cache"` and a learner\'s with `"use cache: private"`, and link to the page with Main\'s `Link`, which prefetches it in full. Only a page with `ensureStatic = "navigation"` may set `instant = false`, since it\'s whole in its HTML (.agents/guides/web-rendering.md).',
    },
    schema: [],
    type: "problem",
  },
});
