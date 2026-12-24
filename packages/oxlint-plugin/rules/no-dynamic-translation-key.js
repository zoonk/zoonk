import { defineRule } from "@oxlint/plugins";
import { bindsTranslations, isTranslationIdentifier } from "../utils/translation-bindings.js";

function isStringLiteral(node) {
  if (!node) {
    return false;
  }

  if (node.type === "Literal" && typeof node.value === "string") {
    return true;
  }

  return false;
}

function getStaticPropertyName(property) {
  if (!property || property.computed) {
    return null;
  }

  if (property.key.type === "Identifier") {
    return property.key.name;
  }

  if (property.key.type === "Literal" && typeof property.key.value === "string") {
    return property.key.value;
  }

  return null;
}

function isStaticMessageDescriptor(node) {
  if (!node || node.type !== "ObjectExpression") {
    return false;
  }

  let hasStaticMessage = false;

  for (const property of node.properties) {
    if (property.type !== "Property") {
      return false;
    }

    const propertyName = getStaticPropertyName(property);

    if (!propertyName) {
      return false;
    }

    if (propertyName === "message") {
      hasStaticMessage = isStringLiteral(property.value);
    }

    if (
      (propertyName === "id" || propertyName === "description") &&
      !isStringLiteral(property.value)
    ) {
      return false;
    }
  }

  return hasStaticMessage;
}

function isStaticTranslationArgument(node) {
  return isStringLiteral(node) || isStaticMessageDescriptor(node);
}

export default defineRule({
  createOnce(context) {
    return {
      before() {
        return bindsTranslations(context.sourceCode);
      },
      CallExpression(node) {
        const callee = node.callee.type === "MemberExpression" ? node.callee.object : node.callee;

        if (!isTranslationIdentifier({ node: callee, sourceCode: context.sourceCode })) {
          return;
        }

        const firstArg = node.arguments[0];

        if (!firstArg) {
          return;
        }

        if (!isStaticTranslationArgument(firstArg)) {
          context.report({ loc: firstArg.loc, messageId: "noDynamicKey" });
        }
      },
    };
  },

  meta: {
    docs: {
      description:
        "Disallow dynamic keys (variables, expressions, template literals) as the first argument to the t() translation function",
    },
    messages: {
      noDynamicKey:
        'Translation key must be a string literal or static message descriptor. Dynamic keys like t(variable) or t(`template`) break i18n extraction. Use t("String literal") or t({message: "String literal"}) instead.',
    },
    schema: [],
    type: "problem",
  },
});
