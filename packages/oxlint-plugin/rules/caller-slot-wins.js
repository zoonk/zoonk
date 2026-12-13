import { defineRule } from "@oxlint/plugins";

const FUNCTION = new Set(["ArrowFunctionExpression", "FunctionDeclaration", "FunctionExpression"]);

const COMPONENT = /^[A-Z]/u;

function functionName(node) {
  return node.id?.name ?? (node.parent?.type === "VariableDeclarator" ? node.parent.id.name : null);
}

function propNames(param) {
  if (param?.type === "Identifier") {
    return [param.name];
  }

  const rest = param?.type === "ObjectPattern" ? param.properties.at(-1) : null;
  return rest?.type === "RestElement" ? [rest.argument.name] : [];
}

/**
 * The names a component's caller props arrive under, in every component around the element: its
 * props object, or the rest of it. A callback's parameter, such as a mapped row, is no caller's.
 */
function callerPropNames(node) {
  const names = new Set();

  for (let scope = node.parent; scope; scope = scope.parent) {
    if (FUNCTION.has(scope.type) && COMPONENT.test(functionName(scope) ?? "")) {
      for (const name of propNames(scope.params[0])) {
        names.add(name);
      }
    }
  }

  return names;
}

export default defineRule({
  createOnce(context) {
    return {
      JSXOpeningElement(node) {
        const names = callerPropNames(node);

        const spread = node.attributes.findIndex(
          (attribute) =>
            attribute.type === "JSXSpreadAttribute" &&
            attribute.argument.type === "Identifier" &&
            names.has(attribute.argument.name),
        );

        if (spread === -1) {
          return;
        }

        const slot = node.attributes
          .slice(spread + 1)
          .find(
            (attribute) => attribute.type === "JSXAttribute" && attribute.name.name === "data-slot",
          );

        if (slot) {
          context.report({ messageId: "slot", node: slot });
        }
      },
    };
  },
  meta: {
    docs: { description: "A caller's data-slot names the element its props reach." },
    messages: {
      slot: "Move data-slot before the caller's props, so a data-slot the caller passes names this element. To find every element of a kind, give it another attribute, as ListGroup's data-list.",
    },
    schema: [],
    type: "problem",
  },
});
