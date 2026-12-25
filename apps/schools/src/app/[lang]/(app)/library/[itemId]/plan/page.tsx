import { SignInGate } from "@/components/app/sign-in-gate";
import { LibraryChildSkeleton } from "@/components/library/page-skeleton";
import { MadeToFit } from "@/components/plan/made-to-fit";
import { type PlanTime } from "@/components/plan/plan-parts";
import { PlanScreen } from "@/components/plan/plan-screen";
import { readDay, readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getItemPath, getNewPlanPath } from "@/lib/school-paths";
import { getPlanDraft } from "@zoonk/core/schools/teaching/get-plan";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/library/[itemId]/plan">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Lesson plan") };
}

/** The day somebody came from, or the class's next free one. */
function pickTime({
  day,
  slot,
  times,
}: {
  day: string | undefined;
  slot: string | string[] | undefined;
  times: readonly PlanTime[];
}): PlanTime | null {
  const free = times.filter(({ itemId }) => itemId === null);
  const asked = free.find((time) => time.day === day && time.slot === Number(slot ?? 1));
  return asked ?? free[0] ?? null;
}

async function Draft({ params, searchParams }: Props) {
  const [{ itemId: askedItem }, query] = await Promise.all([params, searchParams]);
  const itemId = readId(askedItem) ?? notFound();
  const classSubjectId = readId(query.class) ?? notFound();
  const gradeKey = typeof query.grade === "string" ? query.grade : null;
  const versionId = readId(query.mine);
  const answer = await getPlanDraft({ classSubjectId, gradeKey, itemId, versionId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getNewPlanPath({ gradeKey, itemId, subjectId: classSubjectId })} />;
  }

  const { class: schoolClass, ...page } = readyOrMissing(answer);
  const time = pickTime({ day: readDay(query.day), slot: query.slot, times: schoolClass.times });

  return (
    <PlanScreen
      back={{ href: getItemPath({ itemId, subjectId: classSubjectId }), label: page.item.title }}
      draft={{ gradeKey, isAgain: query.again === "1", itemId, time }}
      fit={
        <Suspense fallback={null}>
          <MadeToFit page={page} schoolClass={schoolClass} />
        </Suspense>
      }
      key={`${itemId}:${versionId}`}
      next={null}
      page={page}
      schoolClass={schoolClass}
      seen={null}
    />
  );
}

export default async function DraftPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <LibraryChildSkeleton
          back={{
            href: "/library",
            label: t({ description: "A school's official topics.", message: "Library" }),
          }}
        />
      }
    >
      <Draft {...props} />
    </Suspense>
  );
}
