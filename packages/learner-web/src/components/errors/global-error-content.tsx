"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { readCookie } from "@zoonk/utils/cookies";
import { isJsonObject } from "@zoonk/utils/json";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  type SupportedLocale,
  getFormattingLocale,
  isValidLocale,
} from "@zoonk/utils/locale";
import { NextIntlClientProvider, useExtracted } from "next-intl";
import NextError from "next/error";
import { useEffect, useState } from "react";
import { PageErrorMessage } from "./page-error-message";

type Catalog = { locale: SupportedLocale; messages: Record<string, unknown> };

function getVisitorLocale(): SupportedLocale {
  const [, prefix = ""] = globalThis.location.pathname.split("/");

  if (isValidLocale(prefix)) {
    return prefix;
  }

  const saved = readCookie(LOCALE_COOKIE);

  return saved && isValidLocale(saved) ? saved : DEFAULT_LOCALE;
}

async function loadCatalog(locale: SupportedLocale): Promise<Catalog> {
  const translations: unknown = await import(`../../../messages/${locale}.po`);

  if (!isJsonObject(translations) || !isJsonObject(translations.default)) {
    throw new Error(`Could not load the error page's messages for locale "${locale}".`);
  }

  return { locale, messages: translations.default };
}

function useErrorCatalog(): Catalog | "failed" | null {
  const [catalog, setCatalog] = useState<Catalog | "failed" | null>(null);

  useEffect(() => {
    void loadCatalog(getVisitorLocale())
      .catch(() => loadCatalog(DEFAULT_LOCALE))
      .then(setCatalog, () => setCatalog("failed"));
  }, []);

  return catalog;
}

function HomeLink() {
  const t = useExtracted("shell");

  return (
    // oxlint-disable-next-line next/no-html-link-for-pages -- The app router is what failed.
    <a className={buttonVariants({ variant: "ghost" })} href="/">
      {t("Go to the home page")}
    </a>
  );
}

/** The last error page, drawn with no layout around it, so it brings its own words. Each app adds its styles. */
export default function GlobalErrorContent({ onRetry }: { onRetry: () => void }) {
  const catalog = useErrorCatalog();

  useEffect(() => {
    if (catalog && catalog !== "failed") {
      document.documentElement.lang = catalog.locale;
    }
  }, [catalog]);

  if (catalog === "failed") {
    return <NextError statusCode={0} />;
  }

  if (!catalog) {
    return null;
  }

  return (
    <NextIntlClientProvider
      locale={getFormattingLocale(catalog.locale)}
      messages={catalog.messages}
    >
      <PageErrorMessage homeLink={<HomeLink />} onRetry={onRetry} />
    </NextIntlClientProvider>
  );
}
