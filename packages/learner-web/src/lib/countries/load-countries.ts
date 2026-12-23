"use client";

import { safeAsync } from "@zoonk/utils/error";
import { getBrowserApiUrl } from "../browser-api-url";

/** The API's public, cached list: the browser and the CDN keep it for a day, so pickers share it. */
export async function loadCountries(language: string) {
  const url = `${getBrowserApiUrl()}/v1/countries?language=${encodeURIComponent(language)}`;
  const catalog = safeAsync(() => import("./country-catalog-schema"));
  const { data: response } = await safeAsync(() => fetch(url));

  if (!response?.ok) {
    return null;
  }

  const { data } = await safeAsync<unknown>(() => response.json());
  const { data: schema } = await catalog;
  return schema?.countryCatalogSchema.safeParse(data).data?.countries ?? null;
}
