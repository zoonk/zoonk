import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { PresentationIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Before the first class: the way to make it, or for a teacher that the school hasn't yet. */
export function NoClasses({ canAdd }: { canAdd: boolean }) {
  const t = useExtracted();

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <PresentationIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{canAdd ? t("Make your first class") : t("You don’t have a class yet")}</h2>
        </EmptyTitle>
      </EmptyHeader>
      {canAdd && (
        <EmptyContent>
          <LearnLink className={buttonVariants()} href="/classes/new">
            {t("New class")}
          </LearnLink>
        </EmptyContent>
      )}
    </Empty>
  );
}
