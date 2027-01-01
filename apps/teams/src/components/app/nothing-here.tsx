import { MY_COMPANY_PATH } from "@/lib/company-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@zoonk/ui/components/empty";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** `inFrame`: under the company's own bars, and not alone on a screen, which places it. */
export function NothingHere({ inFrame = false, title }: { inFrame?: boolean; title: string }) {
  const t = useExtracted();

  return (
    <Empty className={cn("flex-none", inFrame && "pt-16 lg:pt-24")}>
      <EmptyHeader>
        <EmptyTitle>
          <h1>{title}</h1>
        </EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        {/* oxlint-disable-next-line zoonk/main-action-in-bar -- The way out of an empty page, under its title. */}
        <LearnLink
          className={buttonVariants({ size: "lg" })}
          href={MY_COMPANY_PATH}
          prefetch={false}
        >
          {t({
            description: "Leads to the first page of somebody's own company, Home.",
            message: "Back to Home",
          })}
        </LearnLink>
      </EmptyContent>
    </Empty>
  );
}
