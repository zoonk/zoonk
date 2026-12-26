import { Closing } from "@/components/closing";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { HeldPressScript, KeepTypingScript } from "@zoonk/ui/components/head-scripts";
import { HeldPressCommit } from "@zoonk/ui/components/held-press-commit";
import { SiteFrame } from "@zoonk/ui/components/site-frame";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { PublicVisitCount } from "@zoonk/usage-data/visit-count";
import { BLOG_URL } from "@zoonk/utils/url";
import { type Metadata } from "next";
import "./globals.css";

/** Every page is written at build, so the build fails on one that reads a request. */
export const ensureStatic = "navigation";

export const metadata: Metadata = {
  alternates: { canonical: "./" },
  description:
    "Product news and release notes from Zoonk, the app that turns your goal into a plan of short lessons.",
  metadataBase: new URL(BLOG_URL),
  title: { default: "Zoonk Blog", template: "%s | Zoonk Blog" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const newsletter = Boolean(process.env.NEWSLETTER_SIGNUP_SECRET?.trim());

  return (
    <html className={FONT_VARIABLES} lang="en">
      {newsletter && (
        <head>
          <KeepTypingScript />
          <HeldPressScript />
        </head>
      )}
      <body className="font-sans antialiased">
        <SiteFrame>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <Closing />
          <SiteFooter newsletter={newsletter} />
        </SiteFrame>

        {newsletter && <HeldPressCommit />}
        <PublicVisitCount />
      </body>
    </html>
  );
}
