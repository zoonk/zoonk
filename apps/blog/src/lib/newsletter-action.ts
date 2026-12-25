"use server";

import { getApiDeploymentHeaders } from "@zoonk/utils/api-deployment";
import { isBot } from "@zoonk/utils/bot";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { getLocaleFromRequest } from "@zoonk/utils/locale-request";
import { logWarning, reportFailure } from "@zoonk/utils/logger";
import { NEWSLETTER_SECRET_HEADER } from "@zoonk/utils/shared-secret";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { API_URL } from "@zoonk/utils/url";
import { checkBotId } from "botid/server";
import { headers } from "next/headers";

export async function subscribeToNewsletterAction(email: Unchecked<string>): Promise<boolean> {
  const secret = process.env.NEWSLETTER_SIGNUP_SECRET?.trim();

  if (!secret || typeof email !== "string") {
    return false;
  }

  if (await isBot(checkBotId)) {
    logWarning("BotID blocked a blog newsletter signup");
    return true;
  }

  const requestHeaders = await headers();
  const locale = getLocaleFromRequest({ acceptLanguage: requestHeaders.get("accept-language") });

  const { data, error } = await safeAsync(async () =>
    fetch(`${API_URL}/internal/newsletter`, {
      body: JSON.stringify({ email, locale }),
      headers: {
        ...(await getApiDeploymentHeaders()),
        "Content-Type": "application/json",
        [NEWSLETTER_SECRET_HEADER]: secret,
      },
      method: "POST",
      redirect: "error",
    }),
  );

  // An address the API refuses is the reader's typo, not a failure to report.
  if (data?.status === httpStatus.badRequest) {
    return false;
  }

  if (error || data.status !== httpStatus.noContent) {
    reportFailure("Blog newsletter signup failed", { details: data?.status, error });
    return false;
  }

  return true;
}
