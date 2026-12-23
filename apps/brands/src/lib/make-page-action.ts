"use server";

import { getApiDeploymentHeaders } from "@zoonk/utils/api-deployment";
import { isBot } from "@zoonk/utils/bot";
import { safeAsync } from "@zoonk/utils/error";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { logWarning, reportFailure } from "@zoonk/utils/logger";
import { BRAND_PAGES_SECRET_HEADER } from "@zoonk/utils/shared-secret";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { API_URL } from "@zoonk/utils/url";
import { checkBotId } from "botid/server";
import { z } from "zod";
import { parseWebsiteAddress } from "./website-address";

const BAD_REQUEST = 400;
const LONGEST_ADDRESS = 2000;

const inputSchema = z.object({ locale: z.string(), website: z.string().max(LONGEST_ADDRESS) });
const pageSchema = z.object({ url: z.url({ protocol: /^https?$/u }) });

type MadePage = { status: "failed" | "invalid" } | { status: "ready"; url: string };

/** Asks the API for the page of the company at `website`, and answers with the address to open. */
export async function makePageAction(
  values: Unchecked<{ locale: string; website: string }>,
): Promise<MadePage> {
  const input = inputSchema.safeParse(values);
  const website = input.success ? parseWebsiteAddress(input.data.website) : null;

  if (!input.success || !website) {
    return { status: "invalid" };
  }

  const locale = getSupportedLocaleFromLanguage(input.data.locale);

  if (await isBot(checkBotId)) {
    logWarning("BotID blocked a company page");
    return { status: "failed" };
  }

  const secret = process.env.BRAND_PAGES_SECRET?.trim();

  if (!secret) {
    reportFailure("Company pages have no secret to ask the API with");
    return { status: "failed" };
  }

  const { data: response, error } = await safeAsync(async () =>
    fetch(`${API_URL}/internal/brand-pages`, {
      body: JSON.stringify({ locale, website }),
      headers: {
        ...(await getApiDeploymentHeaders()),
        [BRAND_PAGES_SECRET_HEADER]: secret,
        "Content-Type": "application/json",
      },
      method: "POST",
      redirect: "error",
    }),
  );

  if (response?.status === BAD_REQUEST) {
    return { status: "invalid" };
  }

  if (error || !response.ok) {
    reportFailure("A company page couldn't be made", { details: response?.status, error });
    return { status: "failed" };
  }

  const { data: page, error: unreadable } = await safeAsync(async () =>
    pageSchema.parse(await response.json()),
  );

  if (unreadable) {
    reportFailure("The API's answer for a company page can't be read", { error: unreadable });
    return { status: "failed" };
  }

  return { status: "ready", url: page.url };
}
