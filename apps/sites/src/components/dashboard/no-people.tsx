import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Nobody to name yet, though some may already be learning without an account. */
export function NoPeople({ unnamed }: { unnamed: number }) {
  const t = useExtracted();

  return (
    <Empty className="flex-none">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <UsersIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("People show here once they sign up on your page")}</h2>
        </EmptyTitle>
        {unnamed > 0 && (
          <EmptyDescription>
            {t(
              "{count, plural, one {# person is trying it without sharing their name} other {# people are trying it without sharing their names}}",
              { count: unnamed },
            )}
          </EmptyDescription>
        )}
      </EmptyHeader>
    </Empty>
  );
}
