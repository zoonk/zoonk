import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { FloatingStartLink, ShownWhenStartAway } from "./page-start";
import { VisitorOnly } from "./visitor-only";

/**
 * The sidebar's copy of the page's own start, first in the footer: the footer sits at the sidebar's end, so it grows up
 * into empty space and "Send feedback" and "Log in" stay put. A collapsed sidebar has no room for its
 * words.
 */
export async function VisitorStartButton() {
  const t = await getExtracted();

  return (
    <VisitorOnly>
      <ShownWhenStartAway className="sidebar-collapsed:hidden pb-2" keepRoom={false}>
        <FloatingStartLink className={cn(buttonVariants(), "w-full")}>
          {t("Build my plan")}
        </FloatingStartLink>
      </ShownWhenStartAway>
    </VisitorOnly>
  );
}
