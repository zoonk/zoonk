import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { getNotFoundWords } from "@zoonk/learner-web/components/learn/not-found-words";

/**
 * Keeps the dashboard around a record this company doesn't have, or no longer does. Its tabs and
 * sidebar are the ways on, as in the app's own missing page.
 */
export default async function MissingRecord() {
  const words = await getNotFoundWords();

  return (
    <DashboardRootPage title={words.title}>
      <p className="text-muted-foreground -mt-4 text-sm">{words.description}</p>
    </DashboardRootPage>
  );
}
