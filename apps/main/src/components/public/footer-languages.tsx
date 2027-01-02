"use client";

import { PageLanguages } from "@zoonk/learner-web/components/page-languages";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { Suspense } from "react";

function LanguageLinks({ pathname }: { pathname: string }) {
  const t = useExtracted("publicFrame");

  return (
    <PageLanguages
      href={pathname}
      label={t({
        description: "[language-label] Label for choosing the app language.",
        message: "Language",
      })}
    />
  );
}

function CurrentPageLanguageLinks() {
  return <LanguageLinks pathname={usePathname()} />;
}

/** With `pathname` the links are in the HTML, so a tap before scripts load opens the same page. */
export function FooterLanguages({ pathname }: { pathname?: string }) {
  if (pathname) {
    return <LanguageLinks pathname={pathname} />;
  }

  return (
    <Suspense fallback={<LanguageLinks pathname="/" />}>
      <CurrentPageLanguageLinks />
    </Suspense>
  );
}
