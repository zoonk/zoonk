import "server-only";

/** The price of AI usage, null while it isn't set: then no company can subscribe or pay for work. */
export function readAiPrice(): number | null {
  const price = Number(process.env.BRAND_AI_PRICE);
  return Number.isFinite(price) && price > 0 ? price : null;
}
