import { APIError, createAuthMiddleware } from "better-auth/api";
import { z } from "zod";
import { stripeClient } from "./client";
import type Stripe from "stripe";

/** What marks everything Stripe holds for a company's plan, which Plus never touches. */
export const COMPANY_KIND = "company";

type CompanyEventHandler = (event: Stripe.Event) => Promise<void>;

declare global {
  /** Next.js bundles instrumentation and routes separately, so a module variable set in `register()` isn't the one routes read. */
  var zoonkCompanyEventHandler: CompanyEventHandler | undefined;
}

/** Core bills companies and depends on this package, so the webhook can't call it itself. */
export function registerCompanyEventHandler(handler: CompanyEventHandler): void {
  globalThis.zoonkCompanyEventHandler = handler;
}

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
 * Takes a company's events before Better Auth sees them: it would save the company's subscription
 * as a learner's Plus. An event it can't read goes on to Better Auth, which refuses it. A failure
 * fails the webhook, so Stripe delivers the event again.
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
