import { START } from "@/components/cta";
import { Logo } from "@/components/logo";
import { SocialLinks } from "@/components/social-links";
import { Analytics } from "@vercel/analytics/next";
import { buttonVariants } from "@zoonk/ui/components/button";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { BLOG_URL } from "@zoonk/utils/url";
import { type Metadata } from "next";
import "@zoonk/ui/styles/globals.css";

export const metadata: Metadata = {
  alternates: { canonical: "./" },
  description:
    "Product news and release notes from Zoonk, the app that builds you a study plan for each day, from any goal.",
  metadataBase: new URL(BLOG_URL),
  title: { default: "Zoonk Blog", template: "%s | Zoonk Blog" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html className={FONT_VARIABLES} lang="en">
      <body className="font-sans antialiased">
        <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-4 py-8 sm:px-6">
          <header className="mb-10 flex items-center justify-between">
            <Logo />

            <a href={START.href} className={buttonVariants({ size: "bar" })}>
              {START.label}
            </a>
          </header>

          <main className="grow">{children}</main>

          <footer className="border-border text-muted-foreground mt-16 border-t pt-6">
            <SocialLinks />
          </footer>
        </div>

        <Analytics debug={false} />
      </body>
    </html>
  );
}
