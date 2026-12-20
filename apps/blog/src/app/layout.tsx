import { START } from "@/components/cta";
import { Logo } from "@/components/logo";
import { SocialLinks } from "@/components/social-links";
import { subscribeToNewsletterAction } from "@/lib/newsletter-action";
import { Analytics } from "@vercel/analytics/next";
import { buttonVariants } from "@zoonk/ui/components/button";
import { EmailSignupForm } from "@zoonk/ui/components/email-signup-form";
import { HeldPressScript, KeepTypingScript } from "@zoonk/ui/components/head-scripts";
import { HeldPressCommit } from "@zoonk/ui/components/held-press-commit";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { BLOG_URL } from "@zoonk/utils/url";
import { type Metadata } from "next";
import "./globals.css";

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
        <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-4 py-8 sm:px-6">
          <header className="mb-10 flex items-center justify-between">
            <Logo />

            <a href={START.href} className={buttonVariants({ size: "bar" })}>
              {START.label}
            </a>
          </header>

          <main className="grow">{children}</main>

          <footer className="border-border text-muted-foreground mt-16 border-t pt-6">
            {newsletter && (
              <div className="text-foreground mb-6" id="newsletter">
                <EmailSignupForm
                  action={subscribeToNewsletterAction}
                  description="Emails about new features, product updates and offers."
                  done="Thanks! Your email is in."
                  failed="Couldn’t add your email. Try again."
                  inputId="newsletter-email"
                  label="News and offers"
                  placeholder="Email"
                  submit="Get updates"
                />
              </div>
            )}
            <SocialLinks />
          </footer>
        </div>

        {newsletter && <HeldPressCommit />}
        <Analytics debug={false} />
      </body>
    </html>
  );
}
