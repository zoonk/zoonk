"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { createBrowserMessages } from "@zoonk/learner-web/i18n/browser-messages";
import { createLanguageMessages } from "@zoonk/learner-web/i18n/messages-provider";
import dynamic from "next/dynamic";

// copied-on-purpose: Next loads one language only when dynamic() holds its import in that app.
export const LearnMessages = createBrowserMessages({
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
});

export function InheritedLearnMessages({ children }: { children: React.ReactNode }) {
  return <LearnMessages locale={useAppLocale()}>{children}</LearnMessages>;
}
