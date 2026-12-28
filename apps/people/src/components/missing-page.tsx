import { readThisAddress } from "@/lib/read-address";
import { NotFoundStatus } from "@zoonk/ui/components/not-found-status";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { SITE_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";
import { PageLink } from "./page-link";
import { PersonFrame } from "./person-frame";

const LINK_CLASS =
  "decoration-foreground/25 self-start text-sm font-medium underline underline-offset-4";

/** An address nobody has. Whoever opens it may never have heard of us. */
async function NobodysPage() {
  const t = await getExtracted();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-5 px-4 pb-16">
      <ZoonkLogo className="size-8" />
      <h1 className="text-headline">{t("Nobody has this page yet")}</h1>
      <p className="text-muted-foreground">
        {t(
          "Zoonk turns what you want to learn into short lessons, and gives you a page to show what you can do.",
        )}
      </p>
      <a className={LINK_CLASS} href={SITE_URL}>
        {t("See how Zoonk works")}
      </a>
    </main>
  );
}

/** Answers 404, under the person's name when the address is somebody's. */
export async function MissingPage() {
  const [t, address] = await Promise.all([getExtracted(), readThisAddress()]);

  return (
    <>
      {address?.person ? (
        <PersonFrame current={null} person={address.person}>
          <div className="flex flex-col items-start gap-4 pt-5 lg:pt-14">
            <h1 className="text-headline">{t("Page not found")}</h1>
            <PageLink className={LINK_CLASS} href="/">
              {address.person.name}
            </PageLink>
          </div>
        </PersonFrame>
      ) : (
        <NobodysPage />
      )}
      <NotFoundStatus />
    </>
  );
}
