import { type InboxQueueName } from "@/data/inbox/get-inbox";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Suspense } from "react";
import { AdminAccount } from "./admin-account";
import { AdminCommandPalette } from "./admin-command-palette";
import { AdminMobileMenu } from "./admin-mobile-menu";
import { AppSidebar } from "./app-sidebar";
import { InboxCount } from "./inbox-count";

function count(queue: InboxQueueName) {
  return (
    <Suspense fallback={null}>
      <InboxCount queue={queue} />
    </Suspense>
  );
}

export default function PrivateLayout({ children }: LayoutProps<"/">) {
  const account = <AdminAccount />;

  const counts = {
    accountDeletions: count("accountDeletions"),
    contentFixes: count("contentFixes"),
    disputedRecordings: count("disputedRecordings"),
    feedback: count("feedback"),
    lawChanges: count("lawChanges"),
    pageDisputes: count("pageDisputes"),
    reports: count("reports"),
    schools: count("schools"),
    sourceChanges: count("sourceChanges"),
    teams: count("teams"),
  };

  return (
    <NuqsAdapter>
      <Suspense fallback={null}>
        <AdminCommandPalette />
      </Suspense>
      <div className="flex min-h-dvh flex-col lg:flex-row">
        <AppSidebar account={account} counts={counts} />

        <div className="flex min-w-0 flex-1 flex-col">
          <Suspense fallback={null}>
            <AdminMobileMenu account={account} counts={counts} />
          </Suspense>
          {children}
        </div>
      </div>
    </NuqsAdapter>
  );
}
