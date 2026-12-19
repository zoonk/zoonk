import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { newsletterSignupSchema } from "@zoonk/core/newsletter/newsletter-contract";
import { subscribeEmailToNewsletter } from "@zoonk/core/newsletter/subscribe-email-to-newsletter";
import { NEWSLETTER_SECRET_HEADER, matchesSharedSecret } from "@zoonk/utils/shared-secret";

/**
 * The blog's server sends an address typed on the blog after BotID let it through. The answer is
 * the same for a new, existing or turned-off address, so it never says who is on the list.
 */
async function acceptSignup(request: Request) {
  if (
    !matchesSharedSecret(
      process.env.NEWSLETTER_SIGNUP_SECRET,
      request.headers.get(NEWSLETTER_SECRET_HEADER),
    )
  ) {
    return errors.unauthorized();
  }

  const input = await readBody(request, newsletterSignupSchema);

  await subscribeEmailToNewsletter({ ...input, source: "blog" });

  return new Response(null, { status: 204 });
}

export const POST = withApiErrorBoundary("/internal/newsletter", acceptSignup);
