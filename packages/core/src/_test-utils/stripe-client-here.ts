/** Whose Stripe the code under test reaches. A test sets `client` to the fake it wants. */
export const stripe: { client: Record<string, unknown> } = { client: {} };

/** `vi.mock("@zoonk/auth/stripe/client", () => import(…))`. */
export const stripeClient = new Proxy({}, { get: (_, key: string) => stripe.client[key] });
