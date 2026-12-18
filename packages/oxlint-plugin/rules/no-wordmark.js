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

  if (name === "img") {
    const src = node.openingElement.attributes.find(
      (attribute) => attribute.type === "JSXAttribute" && attribute.name.name === "src",
    );

    return Boolean(src?.value) && /logo/iu.test(context.sourceCode.getText(src.value));
  }

  const inside = node.children
    .flatMap((child) => rendered(child))
    .filter(({ node: shown }) => !isBlank(shown));

  return inside.length === 1 && isLogo(context, inside[0].node);
}

function isBlank(node) {
  return node.type === "JSXText" && node.value.trim() === "";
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

/**
 * What a child list renders, through expressions such as `{open && <Logo />}`. Each piece keeps the
 * branch it sits in, so `{compact ? <Logo /> : name}` isn't read as both side by side.
 */
function rendered(node, branches = []) {
  if (node.type === "JSXExpressionContainer") {
    return rendered(node.expression, branches);
  }

  if (node.type === "LogicalExpression") {
    return rendered(node.right, branches);
  }

  if (node.type === "ConditionalExpression") {
    return [
      ...rendered(node.consequent, [...branches, { side: 0, test: node }]),
      ...rendered(node.alternate, [...branches, { side: 1, test: node }]),
    ];
  }

  if (node.type === "JSXFragment") {
    return node.children.flatMap((child) => rendered(child, branches));
  }

  return [{ branches, node }];
}

function together(first, second) {
  return !first.branches.some((branch) =>
    second.branches.some((other) => other.test === branch.test && other.side !== branch.side),
  );
}

function namesBrand(node) {
  return text(node)?.trim().toLowerCase().startsWith(NAME.toLowerCase()) ?? false;
}

export default defineRule({
  createOnce(context) {
    function check(node) {
      const children = node.children.flatMap((child) => rendered(child));
      const logos = children.filter((child) => isLogo(context, child.node));

      for (const child of children) {
        if (
          !logos.includes(child) &&
          namesBrand(child.node) &&
          logos.some((logo) => together(logo, child))
        ) {
          context.report({ messageId: "wordmark", node: child.node });
        }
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
