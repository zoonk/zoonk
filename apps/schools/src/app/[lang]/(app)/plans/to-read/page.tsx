import { SchoolOnly } from "@/components/app/school-only";
import { PlannedCards } from "@/components/class-plan/planned-cards";
import { CardsSkeleton } from "@/components/library/page-skeleton";
import { canKeepClasses } from "@/lib/can-open";
import { PLANS_TO_READ_PATH } from "@/lib/library-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getPlansToRead } from "@zoonk/core/schools/teaching/get-plans-to-read";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Plans to read") };
}

/** What teachers sent, the soonest class first. */
async function ToRead({ schoolId, timeZone }: { schoolId: string; timeZone: string }) {
  const [t, answer] = await Promise.all([getExtracted(), getPlansToRead({ schoolId })]);
  const plans = readyOrMissing(answer);

  return plans.length > 0 ? (
    <PlannedCards
      lineOf={Object.fromEntries(
        plans.map(({ className, id, teacher }) => [
          id,
          [teacher, className].filter(Boolean).join(", "),
        ]),
      )}
      plans={plans.map(({ day, id, picture, title }) => ({ picture, plan: { day, id }, title }))}
      today={getIsoDay({ now: new Date(), timeZone })}
    />
  ) : (
    <p className="text-muted-foreground text-base">{t("Nothing to read")}</p>
  );
}

export default async function PlansToReadPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{
        href: "/today",
        label: t({ description: "The app's first page.", message: "Today" }),
      }}
      title={t("Plans to read")}
    >
      <Suspense fallback={<CardsSkeleton />}>
        <SchoolOnly can={canKeepClasses} next={PLANS_TO_READ_PATH}>
          {({ school: { id, timeZone } }) => <ToRead schoolId={id} timeZone={timeZone} />}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
