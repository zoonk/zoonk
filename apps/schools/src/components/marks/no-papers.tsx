import { getGradesPath } from "@/lib/school-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Before a term is closed a card would have a name and nothing else: the way to the marks instead. */
export function NoPapers({ classId, label }: { classId: string; label: string }) {
  const t = useExtracted();

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <PrinterIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("Nothing to print yet")}</h2>
        </EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <LearnLink className={buttonVariants()} href={getGradesPath({ classId })}>
          {label}
        </LearnLink>
      </EmptyContent>
    </Empty>
  );
}
