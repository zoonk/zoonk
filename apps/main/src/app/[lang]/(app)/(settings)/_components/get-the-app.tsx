import { AppQrCode } from "@/components/marketing/app-download/app-qr-code";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getExtracted } from "next-intl/server";

const GET_THE_APP_ID = "settings-get-the-app";

/** Beside the settings on a computer, where a phone's camera is the short way to the store. */
export async function GetTheApp() {
  const t = await getExtracted();

  return (
    <PageSection aria-labelledby={GET_THE_APP_ID}>
      <PageSectionHeader>
        <PageSectionTitle id={GET_THE_APP_ID}>{t("Get the app")}</PageSectionTitle>
      </PageSectionHeader>

      <AppQrCode className="size-28 rounded-lg border" />
    </PageSection>
  );
}
