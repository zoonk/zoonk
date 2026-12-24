import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PrivatePageBar } from "@zoonk/ui/patterns/company-page/company-page";
import { getExtracted } from "next-intl/server";

export async function PrivatePageNote() {
  const t = await getExtracted();

  return (
    <span className="text-balance">
      {t({
        description:
          "On a page we made for a company from its website, which opens only from its private link.",
        message: "Only people with this link can see this page",
      })}
    </span>
  );
}

/** Over a page nobody has claimed yet: who can see it, and how it becomes theirs. */
export async function ClaimBanner() {
  const t = await getExtracted();

  return (
    <PrivatePageBar>
      <PrivatePageNote />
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
    </PrivatePageBar>
  );
}
