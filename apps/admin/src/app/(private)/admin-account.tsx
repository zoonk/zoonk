import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Suspense } from "react";
import { AdminAccountMenu } from "./admin-account-menu";

/**
 * The staff check for every page lives here, beside the frame: a page's own data reads check
 * again, so the page and its links render without waiting on it.
 */
async function AdminAccountContent() {
  const { user } = await requireAdminRouteAccess();

  return (
    <AdminAccountMenu account={{ email: user.email, image: user.image ?? null, name: user.name }} />
  );
}

function AdminAccountSkeleton() {
  return (
    <div className="flex h-11 items-center gap-2.5 px-1">
      <Skeleton className="size-6 shrink-0 rounded-full" />
      <Skeleton className="sidebar-collapsed:hidden h-3 w-24" />
    </div>
  );
}

export function AdminAccount() {
  return (
    <Suspense fallback={<AdminAccountSkeleton />}>
      <AdminAccountContent />
    </Suspense>
  );
}
