import { defineRule } from "@oxlint/plugins";

const PRICE_SETTING = /^(?:[A-Z\d]+_)*(?:PRICE|PRICES|PRICING|MARKUP)(?:_[A-Z\d]+)*$/u;
const PRICE_ID = /^price_[A-Za-z\d]{14,}$/u;

export default defineRule({
  createOnce(context) {
    return {
      Literal(node) {
        if (typeof node.value === "string" && PRICE_ID.test(node.value)) {
          context.report({ messageId: "lookupKey", node });
        }
      },
      MemberExpression({ computed, object, property }) {
        const isEnvironment =
          object.type === "MemberExpression" &&
          object.object.name === "process" &&
          object.property.name === "env";

        const name = computed ? property.value : property.name;

        if (isEnvironment && typeof name === "string" && PRICE_SETTING.test(name)) {
          context.report({ messageId: "lookupKey", node: property });
        }
      },
      Property({ key }) {
        if ((key.name ?? key.value) === "price_data") {
          context.report({ messageId: "lookupKey", node: key });
        }
      },
    };
  },
  meta: {
    docs: { description: "What we charge is a price in Stripe, found by its lookup key." },
    messages: {
      lookupKey:
        "Make this a price in Stripe and find it by its lookup key, as getCompanyPriceIds does (packages/core/src/brands/billing/_utils/company-price.ts). An environment variable has to be set in every project and reprices what people already bought, a price ID is another one in test mode, and price_data leaves no price to change. Where Stripe can't be asked, save the price on what was sold.",
    },
    schema: [],
    type: "problem",
  },
});
