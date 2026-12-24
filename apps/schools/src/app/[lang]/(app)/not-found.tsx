import { LeftSchool } from "@/components/app/left-school";
import { SchoolRootPage } from "@/components/app/school-page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

/** Inside the school's frame, for a page that isn't there, isn't theirs to open or isn't anymore. */
export default async function SchoolNotFound() {
  const t = await getExtracted();

  return (
    <SchoolRootPage title={t("Page not found")}>
      <Suspense fallback={null}>
        <LeftSchool />
      </Suspense>
      <LearnLink className={buttonVariants({ className: "self-start" })} href="/today">
        {t({ description: "The day's page, where the app opens.", message: "Today" })}
      </LearnLink>
    </SchoolRootPage>
  );
}
