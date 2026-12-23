import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";

/** Over a page nobody has claimed yet: who can see it, and how it becomes theirs. */
export async function ClaimBanner() {
  const t = await getExtracted();

  return (
    <div className="bg-foreground text-background flex min-h-14 items-center justify-between gap-4 px-(--page-gutter) py-2 text-sm lg:px-8">
      <span className="font-medium text-balance">
        {t({
          description:
            "On a page we made for a company from its website, which opens only from its private link.",
          message: "Only people with this link can see this page",
        })}
      </span>
      <Link
        className={cn(
          buttonVariants({ size: "sm" }),
          "bg-background text-foreground hover:bg-background/90 hit-area shrink-0",
        )}
        href="/claim"
      >
        {t({
          description: "The button that starts taking over the page we made for your company.",
          message: "Make it yours",
        })}
      </Link>
    </div>
  );
}
