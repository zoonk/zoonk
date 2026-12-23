import { MY_COMPANY_PATH } from "@/lib/company-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@zoonk/ui/components/empty";
import { useExtracted } from "next-intl";

/** One answer for a page that isn't there, a company somebody isn't in and a page their role doesn't have. */
export default function NotFound() {
  const t = useExtracted();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center p-5">
      <Empty className="flex-none">
        <EmptyHeader>
          <EmptyTitle>
            <h1>{t("Page not found")}</h1>
          </EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <LearnLink
            className={buttonVariants({ size: "lg" })}
            href={MY_COMPANY_PATH}
            prefetch={false}
          >
            {t({ description: "Leads to somebody's own company.", message: "Go to Today" })}
          </LearnLink>
        </EmptyContent>
      </Empty>
    </main>
  );
}
