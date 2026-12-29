import { getExtracted } from "next-intl/server";
import { SiteTitle } from "../components/learn/site-title";
import { LearnNotFound } from "../frame/learn-not-found";

export async function MissingSubject() {
  const t = await getExtracted();

  return (
    <>
      <SiteTitle>{t("All stages")}</SiteTitle>
      <LearnNotFound />
    </>
  );
}
