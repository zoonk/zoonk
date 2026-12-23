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
import { FileTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function NoDocuments() {
  const t = useExtracted();

  return (
    <Empty className="flex-none">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileTextIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("Lessons teach what your docs say")}</h2>
        </EmptyTitle>
        <EmptyDescription>{t("Add your help center, a file or a GitHub folder.")}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <LearnLink className={buttonVariants()} href="/dashboard/docs/new">
          {t("Add a document")}
        </LearnLink>
      </EmptyContent>
    </Empty>
  );
}
