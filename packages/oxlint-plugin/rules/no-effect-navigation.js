import { defineRule } from "@oxlint/plugins";

const EFFECTS = new Set(["useEffect", "useInsertionEffect", "useLayoutEffect"]);
const WRAPPERS = new Set(["useCallback", "useEffectEvent"]);
const REDIRECTS = new Set(["permanentRedirect", "redirect"]);
const ROUTER_MOVES = new Set(["back", "forward", "push", "replace"]);
const LOCATION_MOVES = new Set(["assign", "replace"]);
const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionDeclaration", "FunctionExpression"]);

function getName(node) {
  if (node?.type === "Identifier") {
    return node.name;
  }

  return node?.type === "MemberExpression" && !node.computed ? node.property.name : null;
}

function findDefinition({ node, sourceCode }) {
  for (let scope = sourceCode.getScope(node); scope; scope = scope.upper) {
    const definition = scope.set.get(node.name)?.defs[0];

    if (definition) {
      return definition;
    }
  }

  return null;
}

/** `router`, or a name bound to `useRouter()`. */
function isRouter({ node, sourceCode }) {
  if (node.type !== "Identifier") {
    return false;
  }

  if (node.name === "router") {
    return true;
  }

  const init = findDefinition({ node, sourceCode })?.node.init;
  return init?.type === "CallExpression" && getName(init.callee) === "useRouter";
}

const BROWSER_GLOBALS = new Set(["document", "globalThis", "self", "window"]);

function isGlobal({ name, node, sourceCode }) {
  return node?.type === "Identifier" && name(node.name) && !findDefinition({ node, sourceCode });
}

/** The browser's `location`: the global, or on `window`, `globalThis`, `self` or `document`. */
function isLocation({ node, sourceCode }) {
  if (node?.type === "MemberExpression") {
    return (
      getName(node) === "location" &&
      isGlobal({ name: (name) => BROWSER_GLOBALS.has(name), node: node.object, sourceCode })
    );
  }

  return isGlobal({ name: (name) => name === "location", node, sourceCode });
}

function isNavigation({ node, sourceCode }) {
  if (node.type === "AssignmentExpression") {
    const { left } = node;

    return (
      isLocation({ node: left, sourceCode }) ||
      (left.type === "MemberExpression" &&
        getName(left) === "href" &&
        isLocation({ node: left.object, sourceCode }))
    );
  }

  if (node.type !== "CallExpression") {
    return false;
  }

  const { callee } = node;

  if (callee.type === "Identifier") {
    return REDIRECTS.has(callee.name);
  }

  const move = getName(callee);

  return (
    callee.type === "MemberExpression" &&
    ((ROUTER_MOVES.has(move) && isRouter({ node: callee.object, sourceCode })) ||
      (LOCATION_MOVES.has(move) && isLocation({ node: callee.object, sourceCode })))
  );
}

/** The function a same-file name runs: a declaration, an arrow, or one wrapped in `useEffectEvent`/`useCallback`. */
function findLocalFunction({ node, sourceCode }) {
  if (node.type !== "Identifier") {
    return null;
  }

  const definition = findDefinition({ node, sourceCode });

  if (definition?.type === "FunctionName") {
    return definition.node;
  }

  const init = definition?.type === "Variable" ? definition.node.init : null;

  if (FUNCTIONS.has(init?.type)) {
    return init;
  }

  const wrapped = init?.type === "CallExpression" && WRAPPERS.has(getName(init.callee));
  return wrapped && FUNCTIONS.has(init.arguments[0]?.type) ? init.arguments[0] : null;
}

/**
 * A listener an effect adds runs on its event, not because the page rendered. A function the
 * effect only names counts where the effect calls it, which `findLocalFunction` follows.
 */
function isSkipped(node, parent) {
  if (!FUNCTIONS.has(node.type)) {
    return false;
  }

  if (node.type === "FunctionDeclaration" || parent?.type === "VariableDeclarator") {
    return true;
  }

  return (
    parent?.type === "CallExpression" &&
    getName(parent.callee) === "addEventListener" &&
    parent.arguments.includes(node)
  );
}

function walk({ node, onNode, parent = null }) {
  if (!node || typeof node.type !== "string" || isSkipped(node, parent)) {
    return;
  }

  onNode(node);

  const children = Object.entries(node)
    .filter(([key]) => key !== "parent")
    .flatMap(([, value]) => (Array.isArray(value) ? value : [value]));

  for (const child of children) {
    if (child && typeof child === "object") {
      walk({ node: child, onNode, parent: node });
    }
  }
}

function navigates({ fn, seen, sourceCode }) {
  let found = false;

  walk({
    node: fn.body,
    onNode(node) {
      if (found) {
        return;
      }

      if (isNavigation({ node, sourceCode })) {
        found = true;
        return;
      }

      const local =
        node.type === "CallExpression"
          ? findLocalFunction({ node: node.callee, sourceCode })
          : null;

      if (local && !seen.has(local)) {
        seen.add(local);
        found = navigates({ fn: local, seen, sourceCode });
      }
    },
  });

  return found;
}

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        if (!EFFECTS.has(getName(node.callee)) || !node.arguments[0]) {
          return;
        }

        const { sourceCode } = context;
        const [argument] = node.arguments;

        const effect = FUNCTIONS.has(argument.type)
          ? argument
          : findLocalFunction({ node: argument, sourceCode });

        if (!effect) {
          return;
        }

        const seen = new Set([effect]);

        if (effect !== argument) {
          if (navigates({ fn: effect, seen, sourceCode })) {
            context.report({ messageId: "effect", node: argument });
          }

          return;
        }

        walk({
          node: effect.body,
          onNode(inner) {
            if (isNavigation({ node: inner, sourceCode })) {
              context.report({ messageId: "effect", node: inner });
              return;
            }

            const local =
              inner.type === "CallExpression"
                ? findLocalFunction({ node: inner.callee, sourceCode })
                : null;

            if (local && !seen.has(local)) {
              seen.add(local);

              if (navigates({ fn: local, seen, sourceCode })) {
                context.report({ messageId: "effect", node: inner });
              }
            }
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description:
        "A page moves the learner because they acted or the server decided, never because it rendered.",
    },
    messages: {
      effect:
        "This effect navigates because the page rendered: it runs on every load, reload and back, races hydration and the router's prefetch, and paints a screen first. Decide where to go on the server (`redirect()` in the page, or a GET route handler when the move sets a cookie), during render with `redirect()` when only the browser knows (a tab's memory), or in the handler of the press or the POST result that asks for it.",
    },
    schema: [],
    type: "problem",
  },
});
