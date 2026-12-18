import { defineRule } from "@oxlint/plugins";
import { elementName } from "../utils/jsx.js";

const NAME = "Zoonk";

function isLogo(context, node) {
  if (node.type !== "JSXElement") {
    return false;
  }

  const name = elementName(node.openingElement);

  if (name.endsWith("Logo")) {
    return true;
  }

  const src = node.openingElement.attributes.find(
    (attribute) => attribute.type === "JSXAttribute" && attribute.name.name === "src",
  );

  return (
    name === "img" && Boolean(src?.value) && /logo/iu.test(context.sourceCode.getText(src.value))
  );
}

/** The words a node shows, or null when part of it isn't plain text. */
function text(node) {
  if (node.type === "JSXText" || (node.type === "Literal" && typeof node.value === "string")) {
    return node.value;
  }

  if (node.type === "Identifier") {
    return node.name === "BRAND_NAME" ? NAME : null;
  }

  if (node.type === "JSXExpressionContainer") {
    return text(node.expression);
  }

  if (node.type === "JSXElement" || node.type === "JSXFragment") {
    const parts = node.children.map((child) => text(child));
    return parts.every((part) => typeof part === "string") ? parts.join("") : null;
  }

  return null;
}

/** What a child list renders, through expressions such as `{open && <Logo />}`. */
function rendered(node) {
  if (node.type === "JSXExpressionContainer") {
    return rendered(node.expression);
  }

  if (node.type === "LogicalExpression") {
    return rendered(node.right);
  }

  if (node.type === "ConditionalExpression") {
    return [...rendered(node.consequent), ...rendered(node.alternate)];
  }

  if (node.type === "JSXFragment") {
    return node.children.flatMap((child) => rendered(child));
  }

  return [node];
}

export default defineRule({
  createOnce(context) {
    function check(node) {
      const children = node.children.flatMap((child) => rendered(child));
      const logo = children.find((child) => isLogo(context, child));

      if (!logo) {
        return;
      }

      const name = children.find((child) => child !== logo && text(child)?.trim().startsWith(NAME));

      if (name) {
        context.report({ messageId: "wordmark", node: name });
      }
    }

    return { JSXElement: check, JSXFragment: check };
  },
  meta: {
    docs: { description: "The logo stands alone, never beside the name." },
    messages: {
      wordmark:
        "Remove the name beside the logo: Zoonk shows its logo alone, never a wordmark. Name a link that is only the logo with `aria-label`.",
    },
    schema: [],
    type: "problem",
  },
});
