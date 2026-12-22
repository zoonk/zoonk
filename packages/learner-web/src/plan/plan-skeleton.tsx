import { Page, PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { TITLE_ROW_CLASS } from "@zoonk/learn/_components/title-row";
import { PageWithAside } from "@zoonk/learn/shell/learn-shell";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";

function PlanHeaderSkeleton({ title }: { title: string }) {
  return (
    <PageHeader>
      <PageHeaderContent className="w-full">
        <div className={cn(TITLE_ROW_CLASS, "gap-y-2")}>
          <PageTitle>{title}</PageTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-7.5 w-24 rounded-lg" />
            <Skeleton className="size-7.5 rounded-lg" />
          </div>
        </div>
      </PageHeaderContent>
    </PageHeader>
  );
}

function SummarySkeleton({ className }: { className: string }) {
  return (
    <div className={cn("flex-col gap-3", className)}>
      <div className="flex items-end justify-between">
        <Skeleton className="h-9 w-32 rounded-md" />
        <Skeleton className="h-3.5 w-16 rounded-sm" />
      </div>
      <Skeleton className="h-2 w-full rounded-xs" />
    </div>
  );
}

function SectionSkeleton({ count }: { count: number }) {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-3 w-24 rounded-sm" />
      <div className="flex flex-col [&>*+*]:border-t">
        {Array.from({ length: count }, (_, index) => (
          <div className="flex h-11 items-center" key={index}>
            <Skeleton className="h-3.5 w-2/3 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  );
}

export async function PlanSkeleton() {
  const t = await getExtracted();

  return (
    <PageWithAside
      aside={
        <>
          <SummarySkeleton className="hidden min-[72rem]:flex" />
          <SectionSkeleton count={3} />
        </>
      }
      asideClassName="sm:max-[72rem]:grid sm:max-[72rem]:grid-cols-2 sm:max-[72rem]:items-start sm:max-[72rem]:gap-x-10"
      asideLabel={t("Your plan at a glance")}
    >
      <Page aria-busy="true">
        <PlanHeaderSkeleton title={t("Plan")} />

        <SummarySkeleton className="flex min-[72rem]:hidden" />
        <SectionSkeleton count={6} />
      </Page>
    </PageWithAside>
  );
}
