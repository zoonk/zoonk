import { readThisAddress } from "@/lib/read-address";
import { UNLISTED_ADDRESS } from "@/lib/unlisted";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import "../globals.css";

/**
 * The folder is `[address]`, never `[host]`: Vercel's router puts the request's own host in place of
 * `$host` in a prefetch's path and answers 404, so every tab would load twice
 * (https://github.com/vercel/vercel/issues/17942).
 *
 * Written on its first visit and served from the edge after it, so nothing here reads a request.
 */
export const ensureStatic = "navigation";

export function generateStaticParams() {
  return [{ address: UNLISTED_ADDRESS }];
}

export default async function RootLayout({ children }: LayoutProps<"/[address]">) {
  const found = await readThisAddress();
  const language = found?.status === "here" ? found.person.language : DEFAULT_LOCALE;

  return (
    <html className={FONT_VARIABLES} lang={language}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
