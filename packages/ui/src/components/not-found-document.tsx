import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { type ReactNode, Suspense } from "react";

/**
 * The whole document of an app's `global-not-found.tsx`. Its address has no language, so the page
 * inside reads the one the reader asked for and says it with its own `lang`.
 */
export function NotFoundDocument({ children, lang }: { children: ReactNode; lang: string }) {
  return (
    <html className={FONT_VARIABLES} lang={lang}>
      <body className="font-sans antialiased">
        <Suspense fallback={<div className="min-h-dvh" />}>{children}</Suspense>
      </body>
    </html>
  );
}
