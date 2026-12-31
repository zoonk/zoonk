import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { SettingsList } from "@/components/settings/settings-list";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getCurrentSchool } from "@/lib/current-school";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { ListDetailSplit } from "@zoonk/learner-web/components/learn/list-detail-split";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

/**
 * From `lg`, the list takes only what its names need and scrolls by itself, and the detail, which may hold a
 * table, takes the rest. Each has the frame's gutter on both its sides, and the detail has the page's bottom room.
 */
const PLACE_CLASSES = {
  detail:
    "contents max-lg:peer-data-list-alone:hidden lg:border-border lg:flex lg:min-w-0 lg:flex-col lg:border-s lg:px-(--page-gutter) lg:pb-(--page-bottom)",
  grid: "lg:-mx-(--page-gutter) lg:-mb-(--page-bottom) lg:grid lg:flex-1 lg:grid-cols-[calc(16rem+2*var(--page-gutter))_minmax(0,1fr)] xl:grid-cols-[calc(17rem+2*var(--page-gutter))_minmax(0,1fr)]",
  list: "hidden max-lg:peer-data-list-alone:contents lg:sticky lg:top-0 lg:block lg:max-h-dvh lg:min-w-0 lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:px-(--page-gutter) lg:pb-8",
} as const;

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
      classes={PLACE_CLASSES}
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
