import { SchoolRootPage } from "@/components/app/school-page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getNotFoundWords } from "@zoonk/learner-web/components/learn/not-found-words";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getExtracted } from "next-intl/server";

/** Keeps the menu around a page this person can't open, which reads as one that isn't there. */
export default async function MissingPage() {
  const [t, words] = await Promise.all([getExtracted(), getNotFoundWords()]);

  return (
    <SchoolRootPage title={words.title}>
      <p className="text-muted-foreground -mt-4 text-sm">{words.description}</p>
      <LearnLink className={buttonVariants({ className: "self-start" })} href="/today">
        {t("Today")}
      </LearnLink>
    </SchoolRootPage>
  );
}
