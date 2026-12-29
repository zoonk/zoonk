import { AuthGate } from "@zoonk/learner-web/components/auth-gate";
import { getMenu } from "@zoonk/learner-web/lib/menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { getExtracted } from "next-intl/server";

export async function ProgressEmptyState({
  isAuthenticated,
  next,
}: {
  isAuthenticated: boolean;
  next: string;
}) {
  const t = await getExtracted();
  const { icon: Icon } = getMenu("stats");

  if (!isAuthenticated) {
    return <AuthGate next={next} />;
  }

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{t("No statistics yet")}</EmptyTitle>
        <EmptyDescription>{t("They show up after your first lesson.")}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
