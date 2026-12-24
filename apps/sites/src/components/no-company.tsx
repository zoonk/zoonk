import {
  NOT_FOUND_ICON,
  getNotFoundWords,
} from "@zoonk/learner-web/components/learn/not-found-words";
import { buttonVariants } from "@zoonk/ui/components/button";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { cn } from "@zoonk/ui/lib/utils";
import { BRANDS_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";

/** An address no company has. Nothing here belongs to anyone, so it leads to where a page is made. */
export async function NoCompany() {
  const [t, { title }] = await Promise.all([getExtracted(), getNotFoundWords()]);

  return (
    <div className={cn("flex min-h-dvh flex-col px-(--page-gutter)", FRAME_GUTTER_CLASS)}>
      <header className="flex h-16 shrink-0 items-center">
        <ZoonkLogo className="size-7" />
      </header>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-start justify-center gap-6 pb-16">
        {NOT_FOUND_ICON}
        <h1 className="text-title">{title}</h1>
        <a className={buttonVariants({ size: "lg" })} href={BRANDS_URL}>
          {t({
            description:
              "On an address where no company has a page: opens the site where a company builds its own.",
            message: "Build an academy for your company",
          })}
        </a>
      </main>
    </div>
  );
}
