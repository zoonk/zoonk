import { AccountContent } from "@/components/account/account-frame";
import { BottomBarSkeleton } from "@zoonk/ui/components/bottom-bar";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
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
    <header className="flex flex-col gap-6">
      <div className="flex items-center gap-3 text-sm font-medium">
        <CompanyMark className="size-8" {...company} />
        <span className="min-w-0 wrap-anywhere">{company.name}</span>
      </div>
      <h1 className="text-title text-balance wrap-anywhere">{title}</h1>
      {children}
    </header>
  );
}

export function ApprovalSkeleton() {
  return (
    <>
      <AccountContent>
        <Skeleton className="h-8 w-40 rounded-lg" />
        <Skeleton className="h-9 w-72 max-w-full rounded-lg" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </AccountContent>
      <BottomBarSkeleton />
    </>
  );
}
