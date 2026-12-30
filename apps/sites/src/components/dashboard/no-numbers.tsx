import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { ChartNoAxesColumnIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The page has no lesson yet, so there's nothing to count. */
export function NoNumbers() {
  const t = useExtracted();

  return (
    <Empty className="flex-none">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ChartNoAxesColumnIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("How far people get in your lessons shows here")}</h2>
        </EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <LearnLink className={buttonVariants()} href="/dashboard/lessons/new">
          {t("Make a lesson")}
        </LearnLink>
      </EmptyContent>
    </Empty>
  );
}
