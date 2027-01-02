import { SignInGate } from "@/components/app/sign-in-gate";
import { type Setting, groupSettings } from "@/components/settings/group-settings";
import { SettingsPage } from "@/components/settings/settings-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getCurrentSchool } from "@/lib/current-school";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { Page } from "@zoonk/learn/_components/page";
import { PendingTitle } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ContractPage from "./contract/page";
import DataPage from "./data/page";
import HistoryPage from "./history/page";
import RolesPage from "./roles/page";
import SchoolLookPage from "./school/page";
import SchoolYearPage from "./year/page";

type Props = PageProps<"/[lang]/settings">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Settings") };
}

/** Everything else on the list is a principal's, whose first is the school. */
function FirstSetting({ setting, ...props }: Props & { setting: Setting }) {
  if (setting === "year") {
    return <SchoolYearPage {...props} />;
  }

  if (setting === "roles") {
    return <RolesPage />;
  }

  if (setting === "data") {
    return <DataPage />;
  }

  if (setting === "history") {
    return <HistoryPage {...props} />;
  }

  return setting === "contract" ? <ContractPage /> : <SchoolLookPage />;
}

async function Home(props: Props) {
  const [person, current] = await Promise.all([getSignedInPerson(), getCurrentSchool()]);

  if (!person) {
    return (
      <Page>
        <SignInGate next="/settings" />
      </Page>
    );
  }

  const [first] = current ? groupSettings(current.areas).flat() : [];
  return first ? <FirstSetting {...props} setting={first} /> : notFound();
}

/** Before a pick, a wide screen opens the list's first setting beside it. A narrow one shows the list alone. */
export default function SettingsHomePage(props: Props) {
  return (
    <Suspense
      fallback={
        <SettingsPage title={<PendingTitle />}>
          <ListSkeleton />
        </SettingsPage>
      }
    >
      <Home {...props} />
    </Suspense>
  );
}
