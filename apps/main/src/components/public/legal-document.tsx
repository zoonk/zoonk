import { LegalArticle } from "@zoonk/ui/components/legal-article";
import { type ReactNode } from "react";
import { PublicPage } from "./public-page";
import "./public-site.css";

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
      <LegalArticle lang={lang}>{children}</LegalArticle>
    </PublicPage>
  );
}
