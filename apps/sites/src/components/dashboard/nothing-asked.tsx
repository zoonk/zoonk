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
import { MessageCircleQuestionIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Nobody brought a problem yet: the company can bring what its customers already asked. */
export function NothingAsked({ canManage }: { canManage: boolean }) {
  const t = useExtracted();

  return (
    <Empty className="flex-none">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MessageCircleQuestionIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("What people ask on your page shows here")}</h2>
        </EmptyTitle>
        {canManage && (
          <EmptyDescription>
            {t("Start with the questions your support team already gets.")}
          </EmptyDescription>
        )}
      </EmptyHeader>
      {canManage && (
        <EmptyContent>
          <LearnLink className={buttonVariants()} href="/dashboard/problems/tickets">
            {t("Add tickets")}
          </LearnLink>
        </EmptyContent>
      )}
    </Empty>
  );
}
