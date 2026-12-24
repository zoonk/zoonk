import { SchoolRootPage } from "@/components/app/school-page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getExtracted } from "next-intl/server";

/** Inside the school's frame, for a page that isn't there or isn't this person's to open. */
export default async function SchoolNotFound() {
  const t = await getExtracted();

  return (
    <SchoolRootPage title={t("Page not found")}>
      <LearnLink className={buttonVariants({ className: "self-start" })} href="/today">
        {t({ description: "The day's page, where the app opens.", message: "Today" })}
      </LearnLink>
    </SchoolRootPage>
  );
}
