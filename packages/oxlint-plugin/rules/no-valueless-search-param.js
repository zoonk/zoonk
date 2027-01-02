import { defineRule } from "@oxlint/plugins";

const VALUELESS = /[^\s?&][?&][a-z][\w-]*(?:&|$)/iu;

/** An address, never a sentence with a question in it. */
function isAddress(text) {
  return /^(?:https?:\/\/|\/|$)/u.test(text) && !/\s/u.test(text);
}

export default defineRule({
  createOnce(context) {
    return {
      Literal(node) {
        if (typeof node.value === "string" && isAddress(node.value) && VALUELESS.test(node.value)) {
          context.report({ messageId: "valueless", node });
        }
      },
      TemplateLiteral(node) {
        // What an expression puts in can be anything, a name and its value too.
        const text = node.quasis.map((quasi) => quasi.value.cooked ?? "").join("$");
        const [first] = node.quasis;
        const starts = first?.value.cooked === "" ? "/" : "";

        if (isAddress(`${starts}${text}`) && VALUELESS.test(text)) {
          context.report({ messageId: "valueless", node });
        }
      },
    };
  },
  meta: {
    docs: { description: "Each part of an address after its `?` has a value." },
    messages: {
      valueless:
        "Give this part of the address a value, such as `?invite=1`: on Vercel, one without a value is gone by the time a page behind the proxy reads it.",
    },
    schema: [],
    type: "problem",
  },
});
