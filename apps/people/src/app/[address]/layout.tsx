import { readThisAddress } from "@/lib/read-address";
import { UNLISTED_ADDRESS } from "@/lib/unlisted";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import "../globals.css";

/**
 * The folder is `[address]`, never `[host]`: Vercel reads `$host` in a prefetch's path as the request's
 * own host and answers 404, so every tab would load twice.
 *
 * Written on its first visit and served from the edge after it, so nothing here reads a request.
 */
export const ensureStatic = "navigation";

export function generateStaticParams() {
  return [{ address: UNLISTED_ADDRESS }];
}

export default async function RootLayout({ children }: LayoutProps<"/[address]">) {
  const address = await readThisAddress();

  return (
    <html className={FONT_VARIABLES} lang={address?.person?.language ?? DEFAULT_LOCALE}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
