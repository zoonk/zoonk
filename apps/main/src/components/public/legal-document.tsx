import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";
import { FIRST_SCREEN_TOP_CLASS } from "./landing-styles";
import { PUBLIC_COLUMN_CLASS, PublicPage } from "./public-page";
import "./legal-document.css";
import "./public-site.css";

/**
 * Japanese and Korean headings keep normal tracking: the tightening that suits Latin letters crowds
 * their full-width characters. Japanese has no spaces, so its headings break between phrases
 * instead of mid-word.
 */
export function LegalDocument({
  children,
  lang,
  pathname,
}: {
  children: ReactNode;
  lang?: string;
  pathname: "/commercial-disclosure" | "/privacy" | "/terms";
}) {
  return (
    <PublicPage pathname={pathname}>
      <article
        className={cn(
          PUBLIC_COLUMN_CLASS,
          FIRST_SCREEN_TOP_CLASS.page,
          "legal-document prose max-w-[704px] pb-24 [&_li>ul]:my-2 [&:is(:lang(ja),:lang(ko))_:is(h1,h2,h3)]:tracking-normal [&:lang(ja)_:is(h1,h2,h3)]:[word-break:auto-phrase]",
        )}
        lang={lang}
      >
        {children}
      </article>
    </PublicPage>
  );
}
