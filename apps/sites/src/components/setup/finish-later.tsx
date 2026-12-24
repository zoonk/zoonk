import { buttonVariants } from "@zoonk/ui/components/button";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { BRANDS_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";

/**
 * Everything is saved as it's added. It goes back to where they came from, whose way to log in opens
 * this step again.
 */
export function FinishLater() {
  const t = useExtracted();

  return (
    <DocumentLink
      className={buttonVariants({ edge: "end", size: "bar", variant: "ghost" })}
      href={BRANDS_URL}
    >
      {t("Finish later")}
    </DocumentLink>
  );
}
