import { OpenZoonkScreen } from "@/components/open-zoonk-screen";
import { getExtracted } from "next-intl/server";

export default async function UntrustedOriginPage() {
  const t = await getExtracted();

  return (
    <OpenZoonkScreen
      description={t("Go to Zoonk and log in again.")}
      title={t("That link didn't work")}
    />
  );
}
