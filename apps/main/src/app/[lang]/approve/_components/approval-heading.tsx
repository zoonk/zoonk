import { AccountContent } from "@/components/account/account-frame";
import { BottomBarSkeleton } from "@zoonk/ui/components/bottom-bar";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { DecisionHeading, DecisionHeadingSkeleton } from "@zoonk/ui/components/decision-heading";
import { Skeleton } from "@zoonk/ui/components/skeleton";

export type ApprovalCompany = { color: string | null; logo: string | null; name: string };

export function ApprovalHeading({
  children,
  company,
  title,
}: {
  children?: React.ReactNode;
  company: ApprovalCompany;
  title: string;
}) {
  return (
    <DecisionHeading
      mark={
        <div className="flex items-center gap-3 text-sm font-medium">
          <CompanyMark className="size-8" {...company} />
          <span className="min-w-0">{company.name}</span>
        </div>
      }
      title={title}
    >
      {children}
    </DecisionHeading>
  );
}

export function ApprovalSkeleton() {
  return (
    <>
      <AccountContent>
        <DecisionHeadingSkeleton
          className="w-72"
          mark={<Skeleton className="h-8 w-40 rounded-lg" />}
        />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </AccountContent>
      <BottomBarSkeleton />
    </>
  );
}
