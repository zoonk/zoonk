import { OWN_LANGUAGE } from "@/lib/language";
import { readLanguage } from "@/lib/read-address";
import { UNLISTED_ADDRESS } from "@/lib/unlisted";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import "../../globals.css";

/**
 * The folder is `[address]`, never `[host]`: Vercel's router puts the request's own host in place of
 * `$host` in a prefetch's path and answers 404, so every tab would load twice
 * (https://github.com/vercel/vercel/issues/17942).
 *
 * Written on its first visit and served from the edge after it, so nothing here reads a request.
 */
export const ensureStatic = "navigation";

export function generateStaticParams() {
  return [{ address: UNLISTED_ADDRESS, lang: OWN_LANGUAGE }];
}

export default async function RootLayout({ children }: LayoutProps<"/[address]/[lang]">) {
  return (
    <html className={FONT_VARIABLES} lang={await readLanguage()}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
