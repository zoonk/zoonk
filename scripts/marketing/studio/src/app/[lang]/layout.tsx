import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { NextIntlClientProvider } from "next-intl";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import "@/app/base.css";
import "./studio.css";

export default async function Studio({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;

  return (
    <html lang={lang} className={FONT_VARIABLES}>
      <body className="font-sans antialiased">
        <NuqsAdapter>
          <NextIntlClientProvider>{children}</NextIntlClientProvider>
        </NuqsAdapter>
      </body>
    </html>
  );
}
