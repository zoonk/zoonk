import { PageLink } from "@/components/page-link";
import { getMissingMetadata } from "@/lib/page-metadata";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import "./globals.css";

export function generateMetadata(): Promise<Metadata> {
  return getMissingMetadata();
}

/** An address no route matches, such as `/wp-login.php`: one file for everybody, so it names nobody. */
export default async function GlobalNotFound() {
  const t = await getExtracted();

  return (
    <html className={FONT_VARIABLES} lang="en">
      <body className="font-sans antialiased">
        <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-4 pb-16">
          <h1 className="text-headline">{t("Page not found")}</h1>
          <PageLink
            className="decoration-foreground/25 self-start text-sm font-medium underline underline-offset-4"
            href="/"
          >
            {t("Home")}
          </PageLink>
        </main>
      </body>
    </html>
  );
}
