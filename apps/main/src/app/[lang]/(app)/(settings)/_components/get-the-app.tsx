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

      {/* 33 squares of 4px, two of them the white around the code, which shows only on a dark page: there the tile sits on the title's edge, and on a white page the code itself does. */}
      <AppQrCode className="-m-2 size-33 rounded-lg dark:m-0" />
    </PageSection>
  );
}
