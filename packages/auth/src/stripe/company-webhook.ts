import { APIError, createAuthMiddleware } from "better-auth/api";
import { z } from "zod";
import { stripeClient } from "./client";
import { COMPANY_KIND } from "./company-events";
import type Stripe from "stripe";

const metadata = z.object({ kind: z.string().optional() }).nullish();

/** An invoice says whose it is through its subscription. */
const companyObject = z.object({
  metadata,
  parent: z.object({ subscription_details: z.object({ metadata }).nullish() }).nullish(),
});

function isCompanyEvent(event: Stripe.Event): boolean {
  const { data } = companyObject.safeParse(event.data.object);

  return [data?.metadata, data?.parent?.subscription_details?.metadata].some(
    (entry) => entry?.kind === COMPANY_KIND,
  );
}

async function readEvent({ request, secret }: { request: Request; secret: string }) {
  const signature = request.headers.get("stripe-signature");

  return signature
    ? stripeClient.webhooks.constructEventAsync(await request.clone().text(), signature, secret)
    : null;
}

/**
 * Takes a company's events before Better Auth sees them: it would write the company's new
 * subscription over the row of its old one. An event it can't read goes on to Better Auth, which
 * refuses it. A failure fails the webhook, so Stripe delivers the event again.
 */
export function companyWebhook(secret: string) {
  return {
    handler: createAuthMiddleware(async (context) => {
      const event = context.request
        ? // oxlint-disable-next-line zoonk/no-silent-catch -- Better Auth's own handler reads the same request next and refuses a bad signature.
          await readEvent({ request: context.request, secret }).catch(() => null)
        : null;

      if (!event || !isCompanyEvent(event)) {
        return;
      }

      const handler = globalThis.zoonkCompanyEventHandler;

      if (!handler) {
        throw new APIError("INTERNAL_SERVER_ERROR", {
          message: "No company billing handler is registered.",
        });
      }

      await handler(event);
      return context.json({ success: true });
    }),
    matcher: (context: { path?: string }) => context.path === "/stripe/webhook",
  };
}
