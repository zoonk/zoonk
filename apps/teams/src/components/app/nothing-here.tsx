import { MY_COMPANY_PATH } from "@/lib/company-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@zoonk/ui/components/empty";
import { useExtracted } from "next-intl";

export function NothingHere({ title }: { title: string }) {
  const t = useExtracted();

  return (
    <Empty className="flex-none">
      <EmptyHeader>
        <EmptyTitle>
          <h1>{title}</h1>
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
  );
}
