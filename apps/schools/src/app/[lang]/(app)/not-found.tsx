import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { SearchXIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** One page for what isn't there and what isn't theirs. */
export default async function NotFound() {
  const t = await getExtracted();

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchXIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h1>{t("This page isn’t here")}</h1>
        </EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <LearnLink className={buttonVariants({ variant: "outline" })} href="/today">
          {t("Today")}
        </LearnLink>
      </EmptyContent>
    </Empty>
  );
}
