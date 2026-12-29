import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { PackageIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** A company's products come from its website. */
export function NoProducts() {
  const t = useExtracted();

  return (
    <Empty className="flex-none">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <PackageIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("No products yet")}</h2>
        </EmptyTitle>
        <EmptyDescription>{t("We find them on your website.")}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <LearnLink className={buttonVariants()} href="/dashboard/sources/new">
          {t("Add a website")}
        </LearnLink>
      </EmptyContent>
    </Empty>
  );
}
