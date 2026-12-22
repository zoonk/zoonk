"use server";

import {
  newsletterSignupSchema,
  newsletterUpdateSchema,
} from "@zoonk/core/newsletter/newsletter-contract";
import { setNewsletter } from "@zoonk/core/newsletter/set-newsletter";
import { subscribeEmailToNewsletter } from "@zoonk/core/newsletter/subscribe-email-to-newsletter";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { isBot } from "@zoonk/utils/bot";
import { logWarning } from "@zoonk/utils/logger";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { checkBotId } from "botid/server";

export async function subscribeToNewsletterAction(
  locale: Unchecked<string>,
  email: Unchecked<string>,
): Promise<boolean> {
  if (await isBot(checkBotId)) {
    logWarning("BotID blocked a site newsletter signup");
    return true;
  }

  const parsed = newsletterSignupSchema.safeParse({ email, locale });

  if (!parsed.success) {
    return false;
  }

  await subscribeEmailToNewsletter({ ...parsed.data, source: "site" });
  return true;
}

export async function setNewsletterAction(input: unknown): Promise<boolean> {
  const parsed = newsletterUpdateSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("setNewsletterAction", parsed.error);
    return false;
  }

  const result = await setNewsletter(parsed.data);
  return result.status === "ready";
}
