import { SETUP_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PrivatePageBar } from "@zoonk/ui/patterns/company-page/company-page";
import { LockIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/**
 * Over an academy only its team opens, and over the dashboard they change it in: the way to the other
 * and, for an owner, to show it to everyone.
 */
export async function PrivateBar({ over }: { over: "academy" | "dashboard" }) {
  const [t, dashboard] = await Promise.all([getExtracted(), getBrandDashboard()]);
  const isOwner = dashboard.status === "ready" && dashboard.person.role === "owner";

  return (
    <PrivatePageBar className={cn(over === "dashboard" && "lg:px-(--page-gutter)")}>
      <span className="flex min-w-0 items-center gap-2.5">
        <LockIcon aria-hidden="true" className="size-4 shrink-0" />
        {t({
          description:
            "On a company's academy before it goes live, for its team: nobody else can open it yet.",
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
            : t({
                description:
                  "The button in a company's dashboard that opens its academy as customers will see it.",
                message: "See it",
              })}
        </Link>
        {isOwner && (
          <Link
            className={cn(
              buttonVariants({ size: "sm" }),
              "bg-background text-foreground hover:bg-background/90 hit-area",
            )}
            href={`${SETUP_PATH}/live`}
          >
            {t({
              description: "The button that shows a company's academy to everyone.",
              message: "Go live",
            })}
          </Link>
        )}
      </span>
    </PrivatePageBar>
  );
}
