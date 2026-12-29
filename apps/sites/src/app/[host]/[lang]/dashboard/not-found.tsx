import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getNotFoundWords } from "@zoonk/learner-web/components/learn/not-found-words";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { getExtracted } from "next-intl/server";

/** Keeps the dashboard around a record this company doesn't have, or no longer does. */
export default async function MissingRecord() {
  const [t, words] = await Promise.all([getExtracted(), getNotFoundWords()]);

  return (
    <DashboardRootPage title={words.title}>
      <p className="text-muted-foreground -mt-4 text-sm">{words.description}</p>
      <BottomBar>
        <BottomBarActions>
          <EnterLink href="/dashboard" size="lg">
            {t("Home")}
          </EnterLink>
        </BottomBarActions>
      </BottomBar>
    </DashboardRootPage>
  );
}
