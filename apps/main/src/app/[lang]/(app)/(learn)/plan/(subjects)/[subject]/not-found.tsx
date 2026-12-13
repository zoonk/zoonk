import { getExtracted } from "next-intl/server";
import { LearnNotFound } from "../../../_components/learn-not-found";

export default async function MissingSubject() {
  const t = await getExtracted();

  return (
    <>
      <title>{`${t("Plan")} | Zoonk`}</title>
      <LearnNotFound />
    </>
  );
}
