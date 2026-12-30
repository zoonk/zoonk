import { AuthPageFrame } from "@/components/auth-page-frame";
import { LoginHintScript } from "@/components/login-hint-script";
import { getAuthPageLocale } from "@/i18n/page-locale";
import {
  HeldPressScript,
  KeepTypingScript,
  PendingLinkScript,
} from "@zoonk/ui/components/head-scripts";
import { HeldPressCommit } from "@zoonk/ui/components/held-press-commit";
import { Toaster } from "@zoonk/ui/components/toast";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getExtracted } from "next-intl/server";
import { AuthAnalytics } from "./auth-analytics";
import "../../globals.css";

/** Apps open these pages in a new document, so the CDN must answer before any function runs. */
export const ensureStatic = "shell";

/** Only the supported languages have these pages; any other answers with the app's 404 page. */
export const unstable_paramMatching = { locale: "not-found" };

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((supported) => ({ locale: supported }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return { title: t("Log in to Zoonk") };
}

export default async function AuthLayout({ children }: LayoutProps<"/auth/[locale]">) {
  const [t, appLocale] = await Promise.all([getExtracted(), getAuthPageLocale()]);

  return (
    <html className={FONT_VARIABLES} lang={appLocale} suppressHydrationWarning>
      <head>
        <KeepTypingScript />
        <HeldPressScript />
        <PendingLinkScript />
        <LoginHintScript />
      </head>
      <body className="bg-background font-sans antialiased">
        <NextIntlClientProvider>
          <AuthPageFrame>{children}</AuthPageFrame>
          <Toaster
            closeLabel={t("Close")}
            label={t({
              description:
                "What a screen reader calls the place on every page where short messages show, such as “Saved.”",
              message: "Notifications",
            })}
          />
          <HeldPressCommit />
          <AuthAnalytics />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
