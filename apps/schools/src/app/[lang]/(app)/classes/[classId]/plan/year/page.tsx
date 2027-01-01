import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassYear, YearCount } from "@/components/class-plan/class-year";
import { isSameTrack, pickTrack, planSubject } from "@/components/class-plan/pick-subject";
import { ReadPage } from "@/components/library/page-skeleton";
import { getClassYearPath } from "@/lib/library-paths";
import { readClassPlan } from "@/lib/read-class-plan";
import { readId, readPlanPlace } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPlanPath } from "@/lib/school-paths";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/classes/[classId]/plan/year">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("This year") };
}

/** Everything a subject's curriculum asks of a class this year, and what it had already. */
async function Year(props: Props) {
  const [t, { classId, planned, query, seen }] = await Promise.all([
    getExtracted(),
    readClassPlan(props),
  ]);

  const { gradeKey = null } = readPlanPlace(query);
  const subjectId = readId(query.subject);

  if (seen.status === "signedOut") {
    return <SignInGate next={getClassYearPath(classId, { gradeKey, subjectId })} />;
  }

  const { hasLessons, languages, may } = readyOrMissing(seen);

  if (!may.plan) {
    notFound();
  }

  const plans = readyOrMissing(planned);
  const track = pickTrack({ gradeKey, plans, subjectId });
  const year = plans.year.find((one) => track && isSameTrack(one.track, track)) ?? notFound();

  return (
    <PlaceChildPage
      back={{
        href: getClassPlanPath(classId, planSubject(track, subjectId)),
        label: t({
          description: "[noun] What a class is going to be taught.",
          id: "classPlan",
          message: "Plan",
        }),
      }}
      subtitle={<YearCount year={year} />}
      title={t("This year")}
    >
      <ClassYear hasLessons={hasLessons} languages={languages} year={year} />
    </PlaceChildPage>
  );
}

export default function ClassYearPage(props: Props) {
  return (
    <ReadPage from="classes">
      <Year {...props} />
    </ReadPage>
  );
}
