import { buttonVariants } from "@zoonk/ui/components/button";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { MAIN_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";

/** Everything is saved as it's added, so leaving goes to the list where the company waits. */
export function FinishLater() {
  const t = useExtracted();

  return (
    <DocumentLink
      className={buttonVariants({ edge: "end", size: "bar", variant: "ghost" })}
      href={new URL("/companies", MAIN_URL).toString()}
    >
      {t("Finish later")}
    </DocumentLink>
  );
}
