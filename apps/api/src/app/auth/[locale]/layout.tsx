import { AuthMain } from "@/components/auth-frame";
import { getAuthPageLocale } from "@/i18n/page-locale";
import { HeldPressScript, KeepTypingScript } from "@zoonk/ui/components/head-scripts";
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

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((supported) => ({ locale: supported }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return { title: t("Log in to Zoonk") };
}

export default async function AuthLayout({ children }: LayoutProps<"/auth/[locale]">) {
  const appLocale = await getAuthPageLocale();

  return (
    <html className={FONT_VARIABLES} lang={appLocale}>
      <head>
        <KeepTypingScript />
        <HeldPressScript />
      </head>
      <body className="bg-background font-sans antialiased">
        <NextIntlClientProvider>
          <AuthMain>{children}</AuthMain>
          <Toaster />
          <HeldPressCommit />
          <AuthAnalytics />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
