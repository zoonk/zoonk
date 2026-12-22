import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getNotFoundWords } from "@zoonk/learner-web/components/learn/not-found-words";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getExtracted } from "next-intl/server";

/** Keeps the dashboard around a record this company doesn't have, or no longer does. */
export default async function MissingRecord() {
  const [t, words] = await Promise.all([getExtracted(), getNotFoundWords()]);

  return (
    <DashboardRootPage title={words.title}>
      <p className="text-muted-foreground -mt-4 text-sm">{words.description}</p>
      <LearnLink className={buttonVariants({ className: "self-start" })} href="/dashboard">
        {t("Home")}
      </LearnLink>
    </DashboardRootPage>
  );
}
