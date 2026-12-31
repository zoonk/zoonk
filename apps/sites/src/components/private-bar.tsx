import { GO_LIVE_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PrivatePageBar } from "@zoonk/ui/patterns/company-page/company-page";
import { LockIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/**
 * Over a page only its team opens, the lessons they try there and the dashboard they change it in:
 * the way to the other and, for an owner, to show it to everyone.
 */
export async function PrivateBar({ over }: { over: "academy" | "frame" }) {
  const [t, dashboard] = await Promise.all([getExtracted(), getBrandDashboard()]);
  const isOwner = dashboard.status === "ready" && dashboard.person.role === "owner";

  return (
    <PrivatePageBar className={cn(over !== "academy" && "lg:px-(--page-gutter)")}>
      <span className="flex min-w-0 items-center gap-2.5">
        <LockIcon aria-hidden="true" className="size-4 shrink-0" />
        {t({
          description:
            "On a company's page before it goes live, for its team: nobody else can open it yet.",
          message: "Only you see this",
        })}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <Link
          className={cn(
            buttonVariants({ size: "sm", variant: "ghost" }),
            "text-background hover:bg-background/15 hover:text-background hit-area",
          )}
          href={over === "academy" ? "/dashboard/courses" : "/"}
        >
          {over === "academy"
            ? t("Edit")
            : t({ description: "Opens the company's own public page.", message: "Your page" })}
        </Link>
        {isOwner && (
          <Link
            className={cn(
              buttonVariants({ size: "sm" }),
              "bg-background text-foreground hover:bg-background/90 hit-area",
            )}
            href={GO_LIVE_PATH}
          >
            {t({
              description: "The button that shows a company's page to everyone.",
              message: "Go live",
            })}
          </Link>
        )}
      </span>
    </PrivatePageBar>
  );
}
