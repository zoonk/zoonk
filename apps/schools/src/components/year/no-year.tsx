import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { CalendarDaysIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** A school nobody finished opening. Whoever runs it goes on where that stopped. */
export function NoYear({ canSetUp, schoolId }: { canSetUp: boolean; schoolId: string }) {
  const t = useExtracted();

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CalendarDaysIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("Your school year isn’t set up yet")}</h2>
        </EmptyTitle>
      </EmptyHeader>
      {canSetUp && (
        <EmptyContent>
          <LearnLink className={buttonVariants()} href={`/setup/${schoolId}`}>
            {t("Set it up")}
          </LearnLink>
        </EmptyContent>
      )}
    </Empty>
  );
}
