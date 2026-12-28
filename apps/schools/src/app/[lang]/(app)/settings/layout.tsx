import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { SettingsList } from "@/components/settings/settings-list";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getCurrentSchool } from "@/lib/current-school";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { ListDetailSplit } from "@zoonk/learner-web/components/learn/list-detail-split";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

/** Whoever has no settings is answered by the page, and beside the list the page has the way in too. */
async function List() {
  const [person, current] = await Promise.all([getSignedInPerson(), getCurrentSchool()]);

  if (!person) {
    return (
      <div className="lg:hidden">
        <SignInGate next="/settings" />
      </div>
    );
  }

  return current && <SettingsList areas={current.areas} school={current.school} />;
}

/** The list is the layout's: it stays, with its place, while one setting after another opens beside it. */
export default async function SettingsLayout({ children }: LayoutProps<"/[lang]/settings">) {
  const t = await getExtracted();

  return (
    <ListDetailSplit
      kind="place"
      list={
        <SchoolRootPage measure="column" title={t("Settings")}>
          <Suspense fallback={<ListSkeleton rows={4} />}>
            <List />
          </Suspense>
        </SchoolRootPage>
      }
    >
      {children}
    </ListDetailSplit>
  );
}
