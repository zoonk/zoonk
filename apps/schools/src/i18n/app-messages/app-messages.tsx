"use client";

import { type SupportedLocale, getFormattingLocale } from "@zoonk/utils/locale";
import dynamic from "next/dynamic";

/** Imported statically, every language's words would load on every page. */
const PROVIDERS = {
  de: dynamic(() => import("./de").then((module) => module.Messages)),
  en: dynamic(() => import("./en").then((module) => module.Messages)),
  es: dynamic(() => import("./es").then((module) => module.Messages)),
  fr: dynamic(() => import("./fr").then((module) => module.Messages)),
  it: dynamic(() => import("./it").then((module) => module.Messages)),
  ja: dynamic(() => import("./ja").then((module) => module.Messages)),
  ko: dynamic(() => import("./ko").then((module) => module.Messages)),
  pl: dynamic(() => import("./pl").then((module) => module.Messages)),
  pt: dynamic(() => import("./pt").then((module) => module.Messages)),
  tr: dynamic(() => import("./tr").then((module) => module.Messages)),
} satisfies Record<SupportedLocale, unknown>;

/** The words the signed-in screens need in the browser, in one script it keeps, instead of inside every page. */
export function AppMessages({
  children,
  locale,
}: {
  children: React.ReactNode;
  locale: SupportedLocale;
}) {
  const Provider = PROVIDERS[locale];
  return <Provider locale={getFormattingLocale(locale)}>{children}</Provider>;
}
