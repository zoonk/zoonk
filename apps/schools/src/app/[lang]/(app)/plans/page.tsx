import { NothingPlanned } from "@/components/class-plan/nothing-planned";
import { PlannedCards } from "@/components/class-plan/planned-cards";
import { LibraryListPage } from "@/components/library/library-list-page";
import { nameClasses } from "@/components/library/own-library";
import { CardsSkeleton } from "@/components/library/page-skeleton";
import { canUseLibrary } from "@/lib/can-open";
import { OWN_LIBRARY_PATH } from "@/lib/library-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getPlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

const MOST_PAST = 60;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Lesson plans") };
}

/** Every plan of theirs, in any class: what's coming, and what was taught. */
async function Plans() {
  const [t, answer] = await Promise.all([getExtracted(), getPlanList({})]);
  const { coming, past, today } = readyOrMissing(answer);
  const taught = past.filter(({ plan }) => plan.itemIds.length > 0).slice(0, MOST_PAST);

  if (coming.length + taught.length === 0) {
    return (
      <NothingPlanned href="/classes">
        {t({
          description: "On a button. Opens the classes, to plan one.",
          message: "Pick a class",
        })}
      </NothingPlanned>
    );
  }

  return (
    <>
      <PlannedCards lineOf={nameClasses(coming)} plans={coming} today={today} />
      {taught.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Taught")}</PageSectionTitle>
          <PlannedCards lineOf={nameClasses(taught)} plans={taught} today={today} />
        </PageSection>
      )}
    </>
  );
}

export default async function PlansPage() {
  const t = await getExtracted();

  return (
    <LibraryListPage
      back={{
        href: OWN_LIBRARY_PATH,
        label: t({
          description: "[teacher-made] What a teacher planned or made.",
          id: "teacherMade",
          message: "Yours",
        }),
      }}
      can={canUseLibrary}
      fallback={<CardsSkeleton />}
      next="/plans"
      title={t("Lesson plans")}
    >
      {() => <Plans />}
    </LibraryListPage>
  );
}
