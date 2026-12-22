import { LearnNotFound } from "@zoonk/learner-web/frame/learn-not-found";
import { getExtracted } from "next-intl/server";

export default async function MissingSubject() {
  const t = await getExtracted();

  return (
    <>
      <title>{`${t("Plan")} | Zoonk`}</title>
      <LearnNotFound />
    </>
  );
}
