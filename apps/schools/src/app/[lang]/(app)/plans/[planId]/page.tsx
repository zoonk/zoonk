import { SignInGate } from "@/components/app/sign-in-gate";
import { LibraryChildSkeleton } from "@/components/library/page-skeleton";
import { MadeToFit } from "@/components/plan/made-to-fit";
import { PlanScreen } from "@/components/plan/plan-screen";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getItemPath, getPlanPath } from "@/lib/school-paths";
import { getPlan } from "@zoonk/core/schools/teaching/get-plan";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/plans/[planId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Lesson plan") };
}

async function Plan({ params }: Props) {
  const [t, { planId: asked }] = await Promise.all([getExtracted(), params]);
  const sessionId = readId(asked) ?? notFound();
  const answer = await getPlan({ sessionId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getPlanPath(sessionId)} />;
  }

  const { next, seen, ...page } = readyOrMissing(answer);

  return (
    <PlanScreen
      back={
        seen.may.read
          ? { href: "/plans", label: t("Plans to read") }
          : {
              href: getItemPath({ itemId: page.item.id, subjectId: seen.class.classSubjectId }),
              label: page.item.title,
            }
      }
      draft={null}
      fit={
        <Suspense fallback={null}>
          <MadeToFit page={page} schoolClass={seen.class} />
        </Suspense>
      }
      key={sessionId}
      next={next}
      page={page}
      schoolClass={seen.class}
      seen={seen}
    />
  );
}

export default async function PlanPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={<LibraryChildSkeleton back={{ href: "/plans", label: t("Lesson plans") }} />}
    >
      <Plan {...props} />
    </Suspense>
  );
}
