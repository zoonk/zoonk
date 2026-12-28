import { readThisAddress } from "@/lib/read-address";
import { UNLISTED_HOST } from "@/lib/unlisted";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import "../globals.css";

/** Written on its first visit and served from the edge after it, so nothing here reads a request. */
export const ensureStatic = "navigation";

export function generateStaticParams() {
  return [{ host: UNLISTED_HOST }];
}

export default async function RootLayout({ children }: LayoutProps<"/[host]">) {
  const address = await readThisAddress();

  return (
    <html className={FONT_VARIABLES} lang={address?.person?.language ?? DEFAULT_LOCALE}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
