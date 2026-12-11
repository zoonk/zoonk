import { defineRule } from "@oxlint/plugins";

const FUNCTION = new Set(["ArrowFunctionExpression", "FunctionDeclaration", "FunctionExpression"]);

/** The names a component's caller props arrive under: its props object, or the rest of it. */
function callerPropNames(node) {
  let scope = node.parent;

  while (scope && !FUNCTION.has(scope.type)) {
    scope = scope.parent;
  }

  const [param] = scope?.params ?? [];

  if (param?.type === "Identifier") {
    return new Set([param.name]);
  }

  const rest = param?.type === "ObjectPattern" ? param.properties.at(-1) : null;

  return new Set(rest?.type === "RestElement" ? [rest.argument.name] : []);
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
